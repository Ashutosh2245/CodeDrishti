import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import type { ExecutionResult, SupportedLanguage } from '@codedrishti/shared';
import { runSpawnedCommand } from './processRunner.js';

export interface SandboxConfig {
  mode: 'docker' | 'local-restricted';
  dockerImage: string;
  timeoutMs: number;
  memoryLimitMb: number;
  maxOutputBytes: number;
}

export function getSandboxConfig(): SandboxConfig {
  const mode =
    process.env.EXECUTION_MODE === 'local-restricted' ? 'local-restricted' : 'docker';
  return {
    mode,
    dockerImage: process.env.EXECUTION_DOCKER_IMAGE || 'codedrishti-sandbox:latest',
    timeoutMs: Math.min(15_000, Math.max(1000, Number(process.env.EXECUTION_TIMEOUT_MS) || 5000)),
    memoryLimitMb: Math.min(512, Math.max(64, Number(process.env.EXECUTION_MEMORY_LIMIT_MB) || 256)),
    maxOutputBytes: Math.min(262_144, Number(process.env.EXECUTION_MAX_OUTPUT_BYTES) || 65_536),
  };
}

function getSourceFilename(language: SupportedLanguage): string {
  switch (language) {
    case 'java':
      return 'Main.java';
    case 'python':
      return 'main.py';
    case 'cpp':
      return 'main.cpp';
    case 'javascript':
      return 'main.js';
  }
}

export function resolveLocalBinary(bin: string): string {
  if (process.platform === 'win32') {
    if (bin === 'java' || bin === 'javac') {
      const jdk21 = 'C:\\Program Files\\Java\\jdk-21.0.12.1\\bin';
      return path.join(jdk21, `${bin}.exe`);
    }
    return bin;
  }
  if (bin === 'python') return 'python3';
  return bin;
}

function buildMinimalEnv(): Record<string, string | undefined> {
  if (process.platform === 'win32') {
    return {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      TEMP: os.tmpdir(),
      TMP: os.tmpdir(),
    };
  }
  return {
    PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
    HOME: '/tmp',
  };
}

function getDockerShellScript(language: SupportedLanguage): string {
  switch (language) {
    case 'python':
      return 'cp /src/main.py /work/main.py && python3 /work/main.py';
    case 'javascript':
      return 'cp /src/main.js /work/main.js && node /work/main.js';
    case 'java':
      return 'cp /src/Main.java /work/Main.java && javac /work/Main.java && java -Xmx192m -cp /work Main';
    case 'cpp':
      return 'cp /src/main.cpp /work/main.cpp && g++ -std=c++20 -O2 /work/main.cpp -o /work/app && /work/app';
  }
}

async function runInDocker(
  tempDir: string,
  language: SupportedLanguage,
  stdin: string,
  config: SandboxConfig
): Promise<ExecutionResult> {
  const containerName = `cm-exec-${crypto.randomUUID().slice(0, 12)}`;
  const script = getDockerShellScript(language);

  const dockerArgs = [
    'run',
    '--rm',
    '-i',
    '--name',
    containerName,
    '--network=none',
    '--user',
    '65534:65534',
    '--read-only',
    '--tmpfs',
    '/tmp:rw,noexec,nosuid,size=64m',
    '--tmpfs',
    '/work:rw,exec,nosuid,size=64m',
    `--memory=${config.memoryLimitMb}m`,
    '--memory-swap',
    `${config.memoryLimitMb}m`,
    '--cpus=0.5',
    '--pids-limit=64',
    '--cap-drop=ALL',
    '--security-opt=no-new-privileges',
    '-v',
    `${tempDir}:/src:ro`,
    config.dockerImage,
    'sh',
    '-c',
    script,
  ];

  const result = await runSpawnedCommand({
    command: 'docker',
    args: dockerArgs,
    cwd: tempDir,
    stdin,
    timeoutMs: config.timeoutMs + 2000,
    maxOutputBytes: config.maxOutputBytes,
    onTimeoutKill: async () => {
      await runSpawnedCommand({
        command: 'docker',
        args: ['rm', '-f', containerName],
        cwd: tempDir,
        timeoutMs: 3000,
        maxOutputBytes: 4096,
      }).catch(() => undefined);
    },
  });

  if (result.timedOut) {
    return {
      success: false,
      status: 'TIMEOUT',
      stdout: result.stdout,
      stderr: result.stderr || `Execution timed out after ${config.timeoutMs}ms`,
      compileOutput: '',
      exitCode: result.exitCode,
      durationMs: result.durationMs,
      memoryKb: 0,
      timedOut: true,
      truncated: result.truncated,
      sandboxMode: 'docker',
    };
  }

  const isCompileError =
    result.exitCode !== 0 &&
    (language === 'java' || language === 'cpp') &&
    /error:|javac|g\+\+|Main\.java:\d+|main\.cpp:\d+/i.test(result.stderr) &&
    result.stdout.length === 0;

  return {
    success: result.exitCode === 0,
    status: result.exitCode === 0 ? 'COMPLETED' : isCompileError ? 'COMPILE_ERROR' : 'RUNTIME_ERROR',
    stdout: result.stdout,
    stderr: isCompileError ? '' : result.stderr,
    compileOutput: isCompileError ? result.stderr : '',
    exitCode: result.exitCode,
    durationMs: result.durationMs,
    memoryKb: 0,
    timedOut: false,
    truncated: result.truncated,
    sandboxMode: 'docker',
  };
}

async function runLocallyRestricted(
  tempDir: string,
  language: SupportedLanguage,
  stdin: string,
  config: SandboxConfig
): Promise<ExecutionResult> {
  const env = buildMinimalEnv();
  let compileOutput = '';

  if (language === 'java') {
    const compile = await runSpawnedCommand({
      command: resolveLocalBinary('javac'),
      args: ['Main.java'],
      cwd: tempDir,
      timeoutMs: config.timeoutMs,
      maxOutputBytes: config.maxOutputBytes,
      env,
    });
    compileOutput = compile.stderr || compile.stdout;
    if (compile.timedOut || compile.exitCode !== 0) {
      return {
        success: false,
        status: compile.timedOut ? 'TIMEOUT' : 'COMPILE_ERROR',
        stdout: '',
        stderr: compileOutput,
        compileOutput,
        exitCode: compile.exitCode,
        durationMs: compile.durationMs,
        memoryKb: 0,
        timedOut: compile.timedOut,
        truncated: compile.truncated,
        sandboxMode: 'local-restricted',
      };
    }

    const run = await runSpawnedCommand({
      command: resolveLocalBinary('java'),
      args: [`-Xmx${config.memoryLimitMb}m`, 'Main'],
      cwd: tempDir,
      stdin,
      timeoutMs: config.timeoutMs,
      maxOutputBytes: config.maxOutputBytes,
      env,
    });
    return {
      success: !run.timedOut && run.exitCode === 0,
      status: run.timedOut ? 'TIMEOUT' : run.exitCode === 0 ? 'COMPLETED' : 'RUNTIME_ERROR',
      stdout: run.stdout,
      stderr: run.timedOut ? `Execution timed out after ${config.timeoutMs}ms` : run.stderr,
      compileOutput,
      exitCode: run.exitCode,
      durationMs: run.durationMs,
      memoryKb: 0,
      timedOut: run.timedOut,
      truncated: run.truncated,
      sandboxMode: 'local-restricted',
    };
  }

  if (language === 'cpp') {
    const exeName = process.platform === 'win32' ? 'app.exe' : 'app';
    const compile = await runSpawnedCommand({
      command: 'g++',
      args: ['-std=c++20', '-O2', 'main.cpp', '-o', exeName],
      cwd: tempDir,
      timeoutMs: config.timeoutMs,
      maxOutputBytes: config.maxOutputBytes,
      env,
    });
    compileOutput = compile.stderr || compile.stdout;
    if (compile.timedOut || compile.exitCode !== 0) {
      return {
        success: false,
        status: compile.timedOut ? 'TIMEOUT' : 'COMPILE_ERROR',
        stdout: '',
        stderr: compileOutput,
        compileOutput,
        exitCode: compile.exitCode,
        durationMs: compile.durationMs,
        memoryKb: 0,
        timedOut: compile.timedOut,
        truncated: compile.truncated,
        sandboxMode: 'local-restricted',
      };
    }

    const run = await runSpawnedCommand({
      command: path.join(tempDir, exeName),
      args: [],
      cwd: tempDir,
      stdin,
      timeoutMs: config.timeoutMs,
      maxOutputBytes: config.maxOutputBytes,
      env,
    });
    return {
      success: !run.timedOut && run.exitCode === 0,
      status: run.timedOut ? 'TIMEOUT' : run.exitCode === 0 ? 'COMPLETED' : 'RUNTIME_ERROR',
      stdout: run.stdout,
      stderr: run.timedOut ? `Execution timed out after ${config.timeoutMs}ms` : run.stderr,
      compileOutput,
      exitCode: run.exitCode,
      durationMs: run.durationMs,
      memoryKb: 0,
      timedOut: run.timedOut,
      truncated: run.truncated,
      sandboxMode: 'local-restricted',
    };
  }

  const command = resolveLocalBinary(language === 'python' ? 'python' : 'node');
  const filename = getSourceFilename(language);
  const run = await runSpawnedCommand({
    command,
    args: [filename],
    cwd: tempDir,
    stdin,
    timeoutMs: config.timeoutMs,
    maxOutputBytes: config.maxOutputBytes,
    env,
  });

  return {
    success: !run.timedOut && run.exitCode === 0,
    status: run.timedOut ? 'TIMEOUT' : run.exitCode === 0 ? 'COMPLETED' : 'RUNTIME_ERROR',
    stdout: run.stdout,
    stderr: run.timedOut ? `Execution timed out after ${config.timeoutMs}ms` : run.stderr,
    compileOutput: '',
    exitCode: run.exitCode,
    durationMs: run.durationMs,
    memoryKb: 0,
    timedOut: run.timedOut,
    truncated: run.truncated,
    sandboxMode: 'local-restricted',
  };
}

export async function executeCodeInSandbox(
  language: SupportedLanguage,
  code: string,
  stdin = '',
  overrideConfig?: Partial<SandboxConfig>
): Promise<ExecutionResult> {
  const config = { ...getSandboxConfig(), ...overrideConfig };
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codedrishti-exec-'));
  const sourceFile = getSourceFilename(language);

  try {
    await fs.writeFile(path.join(tempDir, sourceFile), code, 'utf8');
    if (config.mode === 'docker') {
      return await runInDocker(tempDir, language, stdin, config);
    }
    return await runLocallyRestricted(tempDir, language, stdin, config);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Execution failure';
    return {
      success: false,
      status: 'INTERNAL_ERROR',
      stdout: '',
      stderr: message,
      compileOutput: '',
      exitCode: null,
      durationMs: 0,
      memoryKb: 0,
      timedOut: false,
      truncated: false,
      sandboxMode: config.mode,
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
