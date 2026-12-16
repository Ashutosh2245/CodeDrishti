# Execution & Dry-Run Engine Architecture

## Supported Runtimes

| Language | Runtime / Compiler | Dry-Run Tracer Mechanism |
|---|---|---|
| Java 21 | `javac` + `java` (OpenJDK 21) | JDI/JDWP (`com.sun.jdi` Java agent / debugger bridge) |
| Python 3 | `python3` | `sys.settrace` structured frame & variable snapshot tracer |
| JavaScript | `node` (Node.js 22) | Node.js Inspector Protocol (`inspector` module `Debugger` domain) |
| C++ | `g++` (GCC, C++20 `-g`) | `gdb --interpreter=mi2` MI step & `-var-create` / `-stack-list-variables` |

## Security Sandbox Controls

When Docker isolation is enabled (`EXECUTION_MODE=docker`, required in production):
- Container runs with `--network=none`
- Non-root user (`--user 65534:65534` / `sandbox`)
- `--read-only` rootfs with size-bounded `/tmp` (`tmpfs` `noexec,nosuid` or `/work` `64m`)
- `--memory=256m`, `--cpus=0.5`, `--pids-limit=64`
- `--cap-drop=ALL`, `--security-opt=no-new-privileges`
- Wall-clock execution timeout (default 5s compile / 5s run, max 10s) + stdout/stderr truncation at 64 KB
- Temporary directories cleaned up in `finally` blocks
- Docker socket is **never** mounted inside user containers and **never** exposed to backend HTTP handlers.

## Normalized `ExecutionTrace` Format

```ts
export interface TraceStep {
  stepIndex: number;
  line: number;
  event: 'STEP' | 'CALL' | 'RETURN' | 'EXCEPTION' | 'TERMINATE';
  functionName: string;
  callStack: Array<{ functionName: string; line: number; locals: Record<string, unknown> }>;
  variables: Record<string, { previous?: unknown; current: unknown; type: string; changed: boolean }>;
  stdoutDelta?: string;
  exception?: string;
}
```

Trace collection enforces `MAX_TRACE_STEPS = 500` to protect memory and UI responsiveness on deep loops or recursion.
