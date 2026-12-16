import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type {
  CallStackFrame,
  ExecutionTrace,
  RecursionNode,
  TraceStep,
  VariableDelta,
} from '@codedrishti/shared';
import { getSandboxConfig } from '../sandbox/executionRunner.js';
import { runSpawnedCommand } from '../sandbox/processRunner.js';

// Real Node.js Inspector Protocol (node:inspector) tracer running in a dedicated child process.
const NODE_INSPECTOR_HARNESS = `
const inspector = require('node:inspector');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');

const MAX_STEPS = Number(process.env.CM_MAX_STEPS || '500');
const userFile = path.resolve(process.argv[2]);
const userCode = fs.readFileSync(userFile, 'utf8');
const stdinBuffer = fs.readFileSync(0, 'utf8');

// Intercept stdout/stderr & provide virtual stdin for fs.readFileSync(0, ...)
let stdoutBuf = '';
let stderrBuf = '';
let lastOutLen = 0;

const origReadFileSync = fs.readFileSync.bind(fs);
fs.readFileSync = function(target, ...rest) {
  if (target === 0) {
    const enc = typeof rest[0] === 'string' ? rest[0] : rest[0]?.encoding;
    return enc ? stdinBuffer : Buffer.from(stdinBuffer, 'utf8');
  }
  return origReadFileSync(target, ...rest);
};

const origLog = console.log;
const origErr = console.error;
console.log = (...args) => { stdoutBuf += args.map(String).join(' ') + '\\n'; };
console.error = (...args) => { stderrBuf += args.map(String).join(' ') + '\\n'; };

const session = new inspector.Session();
session.connect();

function post(method, params = {}) {
  return new Promise((resolve, reject) => {
    session.post(method, params, (err, result) => {
      if (err) reject(err);
      else resolve(result);
    });
  });
}

const steps = [];
const recursionTree = [];
const prevVars = new Map();
let truncated = false;
let userScriptId = null;

function formatRemoteValue(val) {
  if (!val) return ['undefined', 'undefined'];
  if (val.type === 'undefined') return ['undefined', 'undefined'];
  if (val.value !== undefined) return [JSON.stringify(val.value), val.type];
  return [val.description || val.className || ('[' + val.type + ']'), val.className || val.type];
}

async function readScopeLocals(callFrame) {
  const locals = {};
  const scope = callFrame.scopeChain.find((s) => s.type === 'local' || s.type === 'block');
  if (!scope || !scope.object?.objectId) return locals;
  try {
    const { result } = await post('Runtime.getProperties', {
      objectId: scope.object.objectId,
      ownProperties: true,
    });
    for (const prop of result || []) {
      if (prop.name.startsWith('__') || prop.name === 'require' || prop.name === 'module' || prop.name === 'exports') continue;
      if (prop.value?.type === 'function') continue;
      const [valStr, valType] = formatRemoteValue(prop.value);
      locals[prop.name] = { valStr, valType };
    }
  } catch {}
  return locals;
}

(async () => {
  await post('Debugger.enable');
  await post('Runtime.enable');

  session.on('Debugger.scriptParsed', (msg) => {
    if (msg.params.url && msg.params.url.includes('user_main.js')) {
      userScriptId = msg.params.scriptId;
    }
  });

  const pauseQueue = [];
  let handling = false;

  async function processPaused(params) {
    const top = params.callFrames[0];
    if (!top) {
      await post('Debugger.resume');
      return;
    }

    const inUserFile = userScriptId && top.location.scriptId === userScriptId;
    if (!inUserFile) {
      await post('Debugger.stepInto');
      return;
    }

    if (steps.length >= MAX_STEPS) {
      truncated = true;
      await post('Debugger.disable');
      return;
    }

    const line = top.location.lineNumber + 1;
    const fnName = top.functionName || '<module>';
    const frameKey = fnName + ':' + params.callFrames.length;
    const locals = await readScopeLocals(top);
    const prev = prevVars.get(frameKey) || {};
    const variables = {};

    for (const [k, info] of Object.entries(locals)) {
      variables[k] = {
        name: k,
        previous: prev[k],
        current: info.valStr,
        type: info.valType,
        changed: prev[k] === undefined || prev[k] !== info.valStr,
      };
    }
    prevVars.set(frameKey, Object.fromEntries(Object.entries(locals).map(([k, v]) => [k, v.valStr])));

    const callStack = params.callFrames
      .filter((f) => f.location.scriptId === userScriptId)
      .reverse()
      .map((f) => ({
        functionName: f.functionName || '<module>',
        line: f.location.lineNumber + 1,
        locals: {},
      }));

    const delta = stdoutBuf.slice(lastOutLen);
    lastOutLen = stdoutBuf.length;

    steps.push({
      stepIndex: steps.length,
      line,
      event: params.reason === 'exception' ? 'EXCEPTION' : 'STEP',
      functionName: fnName,
      callStack,
      variables,
      stdoutDelta: delta,
    });

    await post('Debugger.stepInto');
  }

  session.on('Debugger.paused', (msg) => {
    pauseQueue.push(msg.params);
    if (handling) return;
    handling = true;
    (async () => {
      while (pauseQueue.length > 0) {
        const next = pauseQueue.shift();
        await processPaused(next);
      }
      handling = false;
    })().catch(() => {
      handling = false;
    });
  });

  let exitCode = 0;
  try {
    const wrapped = 'debugger;\\n' + userCode;
    const scriptUrl = pathToFileURL(path.join(path.dirname(userFile), 'user_main.js')).href;
    const fn = vm.compileFunction(wrapped, ['require', 'module', 'exports', '__filename', '__dirname'], {
      filename: scriptUrl,
    });
    const mod = { exports: {} };
    fn(require, mod, mod.exports, userFile, path.dirname(userFile));
  } catch (err) {
    exitCode = 1;
    stderrBuf += (err && err.stack ? err.stack : String(err)) + '\\n';
  } finally {
    await post('Debugger.disable').catch(() => {});
    session.disconnect();
    console.log = origLog;
    console.error = origErr;
  }

  process.stdout.write('\\n__CODEDRISHTI_TRACE_START__\\n');
  process.stdout.write(JSON.stringify({ steps, truncated, recursionTree, stdout: stdoutBuf, stderr: stderrBuf, exitCode }));
  process.stdout.write('\\n__CODEDRISHTI_TRACE_END__\\n');
})();
`;

export async function traceJavaScriptExecution(
  code: string,
  stdin = '',
  maxSteps = 500
): Promise<ExecutionTrace> {
  const config = getSandboxConfig();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codedrishti-jstrace-'));
  const userFile = path.join(tempDir, 'main.js');
  const harnessFile = path.join(tempDir, '_trace_harness.cjs');

  try {
    await fs.writeFile(userFile, code, 'utf8');
    await fs.writeFile(harnessFile, NODE_INSPECTOR_HARNESS, 'utf8');

    const command = config.mode === 'docker' ? 'docker' : 'node';
    const args =
      config.mode === 'docker'
        ? [
            'run',
            '--rm',
            '-i',
            '--network=none',
            '--user',
            '65534:65534',
            '--read-only',
            '--tmpfs',
            '/tmp:rw,noexec,nosuid,size=64m',
            `--memory=${config.memoryLimitMb}m`,
            '--cpus=0.5',
            '--pids-limit=64',
            '--cap-drop=ALL',
            '--security-opt=no-new-privileges',
            '-e',
            `CM_MAX_STEPS=${maxSteps}`,
            '-v',
            `${tempDir}:/src:ro`,
            config.dockerImage,
            'node',
            '/src/_trace_harness.cjs',
            '/src/main.js',
          ]
        : [harnessFile, userFile];

    const run = await runSpawnedCommand({
      command,
      args,
      cwd: tempDir,
      stdin,
      timeoutMs: config.timeoutMs + 2000,
      maxOutputBytes: 1_048_576,
      env:
        config.mode === 'docker'
          ? process.env
          : {
              PATH: process.env.PATH,
              SystemRoot: process.env.SystemRoot,
              CM_MAX_STEPS: String(maxSteps),
            },
    });

    const match = run.stdout.match(/__CODEDRISHTI_TRACE_START__\s*([\s\S]*?)\s*__CODEDRISHTI_TRACE_END__/);
    if (!match) {
      return {
        language: 'javascript',
        steps: [],
        totalSteps: 0,
        truncated: false,
        maxStepsLimit: maxSteps,
        recursionTree: [],
        tracerBackend: 'node-inspector',
        executionResult: {
          success: false,
          status: run.timedOut ? 'TIMEOUT' : 'RUNTIME_ERROR',
          stdout: run.stdout,
          stderr: run.stderr || 'Failed to capture Node.js inspector trace',
          compileOutput: '',
          exitCode: run.exitCode,
          durationMs: run.durationMs,
          memoryKb: 0,
          timedOut: run.timedOut,
          truncated: run.truncated,
          sandboxMode: config.mode,
        },
      };
    }

    const parsed = JSON.parse(match[1]) as {
      steps: TraceStep[];
      truncated: boolean;
      recursionTree: RecursionNode[];
      stdout: string;
      stderr: string;
      exitCode: number;
    };

    // Adjust line numbers by -1 because we prepended `debugger;\n` on line 1
    const adjustedSteps: TraceStep[] = parsed.steps
      .map((s) => ({
        ...s,
        line: Math.max(1, s.line - 1),
        callStack: (s.callStack as CallStackFrame[]).map((f) => ({
          ...f,
          line: Math.max(1, f.line - 1),
        })),
        variables: s.variables as Record<string, VariableDelta>,
      }))
      .filter((_, idx) => idx > 0 || parsed.steps.length === 1);

    return {
      language: 'javascript',
      steps: adjustedSteps.map((s, i) => ({ ...s, stepIndex: i })),
      totalSteps: adjustedSteps.length,
      truncated: parsed.truncated,
      maxStepsLimit: maxSteps,
      recursionTree: parsed.recursionTree,
      tracerBackend: 'node-inspector',
      executionResult: {
        success: !run.timedOut && parsed.exitCode === 0,
        status: run.timedOut ? 'TIMEOUT' : parsed.exitCode === 0 ? 'COMPLETED' : 'RUNTIME_ERROR',
        stdout: parsed.stdout,
        stderr: parsed.stderr,
        compileOutput: '',
        exitCode: parsed.exitCode,
        durationMs: run.durationMs,
        memoryKb: 0,
        timedOut: run.timedOut,
        truncated: run.truncated || parsed.truncated,
        sandboxMode: config.mode,
      },
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
