import { spawn } from 'node:child_process';

export interface SpawnedCommandOptions {
  command: string;
  args: string[];
  cwd: string;
  stdin?: string;
  timeoutMs: number;
  maxOutputBytes: number;
  env?: Record<string, string | undefined>;
  onTimeoutKill?: () => Promise<void> | void;
}

export interface SpawnedCommandOutput {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  truncated: boolean;
  durationMs: number;
}

export async function runSpawnedCommand(
  opts: SpawnedCommandOptions
): Promise<SpawnedCommandOutput> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(opts.command, opts.args, {
      cwd: opts.cwd,
      env: opts.env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let stdoutLen = 0;
    let stderrLen = 0;
    let truncated = false;
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(async () => {
      timedOut = true;
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
      if (opts.onTimeoutKill) {
        try {
          await opts.onTimeoutKill();
        } catch {
          // ignore
        }
      }
    }, opts.timeoutMs);

    child.stdout?.on('data', (chunk: Buffer) => {
      if (stdoutLen < opts.maxOutputBytes) {
        const remaining = opts.maxOutputBytes - stdoutLen;
        stdoutChunks.push(chunk.subarray(0, remaining));
        stdoutLen += Math.min(chunk.length, remaining);
        if (chunk.length > remaining) truncated = true;
      } else {
        truncated = true;
      }
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderrLen < opts.maxOutputBytes) {
        const remaining = opts.maxOutputBytes - stderrLen;
        stderrChunks.push(chunk.subarray(0, remaining));
        stderrLen += Math.min(chunk.length, remaining);
        if (chunk.length > remaining) truncated = true;
      } else {
        truncated = true;
      }
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        stdout: Buffer.concat(stdoutChunks).toString('utf8'),
        stderr: Buffer.concat(stderrChunks).toString('utf8'),
        exitCode: code,
        timedOut,
        truncated,
        durationMs: Date.now() - start,
      });
    });

    if (opts.stdin !== undefined && child.stdin) {
      child.stdin.write(opts.stdin);
    }
    child.stdin?.end();
  });
}
