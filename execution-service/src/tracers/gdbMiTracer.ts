import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { ExecutionTrace, TraceStep, VariableDelta } from '@codedrishti/shared';
import { getSandboxConfig } from '../sandbox/executionRunner.js';
import { runSpawnedCommand } from '../sandbox/processRunner.js';

// Python-driven GDB/MI2 driver script that runs inside the sandbox alongside g++ -g binary
const GDB_MI_DRIVER_PY = `
import subprocess, sys, json, re, os

MAX_STEPS = int(os.environ.get("CM_MAX_STEPS", "500"))
binary = sys.argv[1]
stdin_path = sys.argv[2]

proc = subprocess.Popen(
    ["gdb", "--quiet", "--interpreter=mi2", binary],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    stderr=subprocess.PIPE,
    text=True
)

def send(cmd):
    proc.stdin.write(cmd + "\\n")
    proc.stdin.flush()

def read_until_prompt():
    lines = []
    while True:
        line = proc.stdout.readline()
        if not line:
            break
        line = line.rstrip("\\r\\n")
        if line == "(gdb)":
            break
        lines.append(line)
    return lines

read_until_prompt()
send("-break-insert main")
read_until_prompt()
send(f"-interpreter-exec console \\"run < {stdin_path}\\"")
run_out = read_until_prompt()

steps = []
prev_vars = {}
truncated = False

def parse_kv(text):
    vars_dict = {}
    for m in re.finditer(r'\\{name="([^"]+)",value="((?:[^"\\\\]|\\\\.)*)"\\}', text):
        k = m.group(1)
        v = m.group(2).replace('\\\\"', '"').replace('\\\\\\\\', '\\\\')
        vars_dict[k] = v
    return vars_dict

def extract_stopped_frame(lines):
    for l in lines:
        if l.startswith("*stopped"):
            reason_m = re.search(r'reason="([^"]+)"', l)
            reason = reason_m.group(1) if reason_m else ""
            if "exited" in reason:
                return ("EXITED", None, 0)
            func_m = re.search(r'func="([^"]+)"', l)
            line_m = re.search(r'line="(\\d+)"', l)
            file_m = re.search(r'fullname="([^"]+)"', l)
            if file_m and "main.cpp" not in file_m.group(1):
                return ("EXTERNAL", func_m.group(1) if func_m else "", int(line_m.group(1)) if line_m else 0)
            return ("STOPPED", func_m.group(1) if func_m else "main", int(line_m.group(1)) if line_m else 1)
    return ("UNKNOWN", None, 0)

curr_lines = run_out
while len(steps) < MAX_STEPS:
    state, fn_name, line_no = extract_stopped_frame(curr_lines)
    if state == "EXITED" or state == "UNKNOWN":
        break
    if state == "EXTERNAL":
        send("-exec-finish")
        curr_lines = read_until_prompt()
        continue

    send("-stack-list-variables --simple-values")
    var_lines = read_until_prompt()
    var_blob = "\\n".join(var_lines)
    curr_map = parse_kv(var_blob)
    frame_key = fn_name
    prev = prev_vars.get(frame_key, {})
    variables = {}
    for k, val in curr_map.items():
        variables[k] = {
            "name": k,
            "previous": prev.get(k),
            "current": val,
            "type": "cpp",
            "changed": k not in prev or prev[k] != val
        }
    prev_vars[frame_key] = curr_map

    steps.append({
        "stepIndex": len(steps),
        "line": line_no,
        "event": "STEP",
        "functionName": fn_name,
        "callStack": [{"functionName": fn_name, "line": line_no, "locals": curr_map}],
        "variables": variables,
        "stdoutDelta": ""
    })

    send("-exec-step")
    curr_lines = read_until_prompt()

if len(steps) >= MAX_STEPS:
    truncated = True

send("-gdb-exit")
proc.wait(timeout=2)

print("__CODEDRISHTI_TRACE_START__")
print(json.dumps({"steps": steps, "truncated": truncated}))
print("__CODEDRISHTI_TRACE_END__")
`;

export async function traceCppExecution(
  code: string,
  stdin = '',
  maxSteps = 500
): Promise<ExecutionTrace> {
  const config = getSandboxConfig();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codedrishti-cpptrace-'));

  try {
    await fs.writeFile(path.join(tempDir, 'main.cpp'), code, 'utf8');
    await fs.writeFile(path.join(tempDir, 'stdin.txt'), stdin, 'utf8');
    await fs.writeFile(path.join(tempDir, '_gdb_driver.py'), GDB_MI_DRIVER_PY, 'utf8');

    if (config.mode !== 'docker') {
      // Check if g++ and gdb exist locally
      const gppCheck = await runSpawnedCommand({
        command: 'g++',
        args: ['--version'],
        cwd: tempDir,
        timeoutMs: 2000,
        maxOutputBytes: 1024,
      }).catch(() => null);

      if (!gppCheck || gppCheck.exitCode !== 0) {
        return {
          language: 'cpp',
          steps: [],
          totalSteps: 0,
          truncated: false,
          maxStepsLimit: maxSteps,
          recursionTree: [],
          tracerBackend: 'gdb-mi',
          limitationNote:
            'C++ compiler (g++) and GDB are not installed natively on this host; run with EXECUTION_MODE=docker using the codedrishti-sandbox image for full GDB/MI tracing.',
          executionResult: {
            success: false,
            status: 'INTERNAL_ERROR',
            stdout: '',
            stderr:
              'g++/gdb unavailable on host. Enable Docker sandbox (EXECUTION_MODE=docker) for C++ execution and GDB/MI dry-run tracing.',
            compileOutput: '',
            exitCode: null,
            durationMs: 0,
            memoryKb: 0,
            timedOut: false,
            truncated: false,
            sandboxMode: 'local-restricted',
          },
        };
      }
    }

    const dockerScript = `cp /src/main.cpp /work/main.cpp && cp /src/stdin.txt /work/stdin.txt && cp /src/_gdb_driver.py /work/_gdb_driver.py && g++ -std=c++20 -g -O0 /work/main.cpp -o /work/app && /work/app < /work/stdin.txt > /work/prog.out 2> /work/prog.err; EXIT_CODE=$?; python3 /work/_gdb_driver.py /work/app /work/stdin.txt; echo "__PROG_OUT_START__"; cat /work/prog.out; echo "__PROG_ERR_START__"; cat /work/prog.err; echo "__PROG_EXIT__:$EXIT_CODE"`;

    const run = await runSpawnedCommand({
      command: config.mode === 'docker' ? 'docker' : 'sh',
      args:
        config.mode === 'docker'
          ? [
              'run', '--rm', '-i', '--network=none', '--user', '65534:65534',
              '--read-only', '--tmpfs', '/tmp:rw,noexec,nosuid,size=64m',
              '--tmpfs', '/work:rw,exec,nosuid,size=64m',
              `--memory=${config.memoryLimitMb}m`, '--cpus=0.5', '--pids-limit=64',
              '--cap-drop=ALL', '--security-opt=no-new-privileges',
              '-e', `CM_MAX_STEPS=${maxSteps}`,
              '-v', `${tempDir}:/src:ro`, config.dockerImage, 'sh', '-c', dockerScript,
            ]
          : ['-c', `g++ -std=c++20 -g -O0 main.cpp -o app && ./app < stdin.txt > prog.out 2> prog.err; python3 _gdb_driver.py ./app stdin.txt`],
      cwd: tempDir,
      timeoutMs: config.timeoutMs + 4000,
      maxOutputBytes: 1_048_576,
    });

    const traceMatch = run.stdout.match(/__CODEDRISHTI_TRACE_START__\s*([\s\S]*?)\s*__CODEDRISHTI_TRACE_END__/);
    const outMatch = run.stdout.match(/__PROG_OUT_START__\r?\n([\s\S]*?)__PROG_ERR_START__/);
    const errMatch = run.stdout.match(/__PROG_ERR_START__\r?\n([\s\S]*?)__PROG_EXIT__:(\d+)/);

    if (!traceMatch) {
      return {
        language: 'cpp',
        steps: [],
        totalSteps: 0,
        truncated: false,
        maxStepsLimit: maxSteps,
        recursionTree: [],
        tracerBackend: 'gdb-mi',
        executionResult: {
          success: false,
          status: run.timedOut ? 'TIMEOUT' : 'COMPILE_ERROR',
          stdout: outMatch?.[1] ?? '',
          stderr: run.stderr,
          compileOutput: run.stderr,
          exitCode: run.exitCode,
          durationMs: run.durationMs,
          memoryKb: 0,
          timedOut: run.timedOut,
          truncated: run.truncated,
          sandboxMode: config.mode,
        },
      };
    }

    const parsed = JSON.parse(traceMatch[1]) as { steps: TraceStep[]; truncated: boolean };
    const exitCode = errMatch ? Number(errMatch[2]) : 0;

    return {
      language: 'cpp',
      steps: parsed.steps.map((s) => ({
        ...s,
        variables: s.variables as Record<string, VariableDelta>,
      })),
      totalSteps: parsed.steps.length,
      truncated: parsed.truncated,
      maxStepsLimit: maxSteps,
      recursionTree: [],
      tracerBackend: 'gdb-mi',
      executionResult: {
        success: !run.timedOut && exitCode === 0,
        status: run.timedOut ? 'TIMEOUT' : exitCode === 0 ? 'COMPLETED' : 'RUNTIME_ERROR',
        stdout: outMatch?.[1] ?? '',
        stderr: errMatch?.[1] ?? '',
        compileOutput: '',
        exitCode,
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
