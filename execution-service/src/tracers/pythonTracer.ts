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
import { getSandboxConfig, resolveLocalBinary } from '../sandbox/executionRunner.js';
import { runSpawnedCommand } from '../sandbox/processRunner.js';

const PYTHON_TRACER_SCRIPT = `
import sys, json, io, os, traceback

MAX_STEPS = int(os.environ.get("CM_MAX_STEPS", "500"))
TARGET_FILE = os.path.abspath(sys.argv[1])
STDIN_DATA = sys.stdin.read()

sys.stdin = io.StringIO(STDIN_DATA)
captured_out = io.StringIO()
captured_err = io.StringIO()
orig_stdout = sys.stdout
orig_stderr = sys.stderr

steps = []
prev_vars_by_frame = {}
last_out_len = 0
recursion_nodes = []
frame_node_ids = {}
node_counter = 0
truncated = False

def safe_repr(val):
    try:
        r = repr(val)
        return r if len(r) <= 120 else r[:117] + "..."
    except Exception:
        return "<unprintable>"

def safe_type(val):
    return type(val).__name__

def extract_locals(frame):
    res = {}
    for k, v in frame.f_locals.items():
        if k.startswith("__") and k.endswith("__"):
            continue
        if callable(v) and getattr(v, "__module__", "") != "__main__":
            continue
        if type(v).__name__ == "module":
            continue
        res[k] = (safe_repr(v), safe_type(v))
    return res

def build_call_stack(frame):
    stack = []
    curr = frame
    while curr is not None:
        if os.path.abspath(curr.f_code.co_filename) == TARGET_FILE:
            locs = {k: v[0] for k, v in extract_locals(curr).items()}
            stack.append({
                "functionName": curr.f_code.co_name,
                "line": curr.f_lineno,
                "locals": locs
            })
        curr = curr.f_back
    stack.reverse()
    return stack

def trace_fn(frame, event, arg):
    global last_out_len, node_counter, truncated
    if os.path.abspath(frame.f_code.co_filename) != TARGET_FILE:
        return trace_fn
    if len(steps) >= MAX_STEPS:
        truncated = True
        return None

    fid = id(frame)
    curr_locals = extract_locals(frame)
    prev_locals = prev_vars_by_frame.get(fid, {})
    variables = {}
    for name, (val_str, val_type) in curr_locals.items():
        prev_val = prev_locals.get(name)
        variables[name] = {
            "name": name,
            "previous": prev_val[0] if prev_val else None,
            "current": val_str,
            "type": val_type,
            "changed": prev_val is None or prev_val[0] != val_str
        }
    prev_vars_by_frame[fid] = curr_locals

    full_out = captured_out.getvalue()
    stdout_delta = full_out[last_out_len:]
    last_out_len = len(full_out)

    mapped_event = "STEP"
    exc_msg = None
    if event == "call":
        mapped_event = "CALL"
        node_counter += 1
        nid = f"n{node_counter}"
        parent_id = frame_node_ids.get(id(frame.f_back)) if frame.f_back else None
        frame_node_ids[fid] = nid
        args_str = ", ".join(f"{k}={v[0]}" for k, v in curr_locals.items())
        recursion_nodes.append({
            "id": nid,
            "parentId": parent_id,
            "functionName": frame.f_code.co_name,
            "args": args_str[:120],
            "callStep": len(steps),
            "depth": len(build_call_stack(frame))
        })
    elif event == "return":
        mapped_event = "RETURN"
        nid = frame_node_ids.get(fid)
        if nid:
            for rn in reversed(recursion_nodes):
                if rn["id"] == nid:
                    rn["returnValue"] = safe_repr(arg)
                    rn["returnStep"] = len(steps)
                    break
        prev_vars_by_frame.pop(fid, None)
        frame_node_ids.pop(fid, None)
    elif event == "exception":
        mapped_event = "EXCEPTION"
        exc_msg = f"{arg[0].__name__}: {arg[1]}"

    steps.append({
        "stepIndex": len(steps),
        "line": frame.f_lineno,
        "event": mapped_event,
        "functionName": frame.f_code.co_name,
        "callStack": build_call_stack(frame),
        "variables": variables,
        "stdoutDelta": stdout_delta,
        **({"exception": exc_msg} if exc_msg else {})
    })
    return trace_fn

with open(TARGET_FILE, "r", encoding="utf-8") as f:
    user_code = f.read()

exit_code = 0
sys.stdout = captured_out
sys.stderr = captured_err
try:
    compiled = compile(user_code, TARGET_FILE, "exec")
    ns = {"__name__": "__main__", "__file__": TARGET_FILE}
    sys.settrace(trace_fn)
    exec(compiled, ns, ns)
except Exception:
    exit_code = 1
    traceback.print_exc(file=captured_err)
finally:
    sys.settrace(None)
    sys.stdout = orig_stdout
    sys.stderr = orig_stderr

payload = {
    "steps": steps,
    "truncated": truncated,
    "recursionTree": recursion_nodes,
    "stdout": captured_out.getvalue(),
    "stderr": captured_err.getvalue(),
    "exitCode": exit_code
}
print("__CODEDRISHTI_TRACE_START__")
print(json.dumps(payload))
print("__CODEDRISHTI_TRACE_END__")
`;

export async function tracePythonExecution(
  code: string,
  stdin = '',
  maxSteps = 500
): Promise<ExecutionTrace> {
  const config = getSandboxConfig();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codedrishti-pytrace-'));
  const userFile = path.join(tempDir, 'main.py');
  const tracerFile = path.join(tempDir, '_tracer.py');

  try {
    await fs.writeFile(userFile, code, 'utf8');
    await fs.writeFile(tracerFile, PYTHON_TRACER_SCRIPT, 'utf8');

    const command = config.mode === 'docker' ? 'docker' : resolveLocalBinary('python');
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
            'python3',
            '/src/_tracer.py',
            '/src/main.py',
          ]
        : [tracerFile, userFile];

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
        language: 'python',
        steps: [],
        totalSteps: 0,
        truncated: false,
        maxStepsLimit: maxSteps,
        recursionTree: [],
        tracerBackend: 'sys.settrace',
        executionResult: {
          success: false,
          status: run.timedOut ? 'TIMEOUT' : 'RUNTIME_ERROR',
          stdout: run.stdout,
          stderr: run.stderr || 'Failed to capture Python trace output',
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

    // Normalize variable deltas cleanly
    const normalizedSteps: TraceStep[] = parsed.steps.map((s) => ({
      stepIndex: s.stepIndex,
      line: s.line,
      event: s.event,
      functionName: s.functionName,
      callStack: s.callStack as CallStackFrame[],
      variables: s.variables as Record<string, VariableDelta>,
      stdoutDelta: s.stdoutDelta ?? '',
      ...(s.exception ? { exception: s.exception } : {}),
    }));

    return {
      language: 'python',
      steps: normalizedSteps,
      totalSteps: normalizedSteps.length,
      truncated: parsed.truncated,
      maxStepsLimit: maxSteps,
      recursionTree: parsed.recursionTree,
      tracerBackend: 'sys.settrace',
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
