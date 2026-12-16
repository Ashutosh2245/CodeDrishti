import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { ExecutionTrace, RecursionNode, TraceStep, VariableDelta } from '@codedrishti/shared';
import { getSandboxConfig, resolveLocalBinary } from '../sandbox/executionRunner.js';
import { runSpawnedCommand } from '../sandbox/processRunner.js';

// Real Java JDI (com.sun.jdi) debugger tracer compiled & run on JDK 21.
const JAVA_JDI_BRIDGE = `
import com.sun.jdi.*;
import com.sun.jdi.connect.*;
import com.sun.jdi.event.*;
import com.sun.jdi.request.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

public class JavaJdiTracer {
    private static String esc(String s) {
        if (s == null) return "";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '\\\\': sb.append("\\\\\\\\"); break;
                case '"': sb.append("\\\\\\""); break;
                case '\\n': sb.append("\\\\n"); break;
                case '\\r': sb.append("\\\\r"); break;
                case '\\t': sb.append("\\\\t"); break;
                default:
                    if (c < 0x20) sb.append(String.format("\\\\u%04x", (int) c));
                    else sb.append(c);
            }
        }
        return sb.toString();
    }

    private static String formatValue(Value v) {
        if (v == null) return "null";
        if (v instanceof ArrayReference arr) {
            int len = Math.min(arr.length(), 15);
            List<String> elems = new ArrayList<>();
            for (int i = 0; i < len; i++) {
                elems.add(String.valueOf(arr.getValue(i)));
            }
            if (arr.length() > 15) elems.add("...");
            return "[" + String.join(", ", elems) + "]";
        }
        String s = v.toString();
        return s.length() > 120 ? s.substring(0, 117) + "..." : s;
    }

    public static void main(String[] args) throws Exception {
        String classPath = args[0];
        String mainClass = args[1];
        int maxSteps = args.length > 2 ? Integer.parseInt(args[2]) : 500;
        byte[] stdinBytes = System.in.readAllBytes();

        LaunchingConnector connector = Bootstrap.virtualMachineManager().defaultConnector();
        Map<String, Connector.Argument> connArgs = connector.defaultArguments();
        connArgs.get("main").setValue(mainClass);
        connArgs.get("options").setValue("-cp \\"" + classPath + "\\" -Xmx128m");
        VirtualMachine vm = connector.launch(connArgs);

        Process targetProc = vm.process();
        try (OutputStream targetIn = targetProc.getOutputStream()) {
            targetIn.write(stdinBytes);
            targetIn.flush();
        } catch (IOException ignored) {}

        StringBuilder targetOut = new StringBuilder();
        StringBuilder targetErr = new StringBuilder();
        Thread outReader = new Thread(() -> {
            try (BufferedReader br = new BufferedReader(new InputStreamReader(targetProc.getInputStream(), StandardCharsets.UTF_8))) {
                char[] buf = new char[1024];
                int n;
                while ((n = br.read(buf)) != -1) targetOut.append(buf, 0, n);
            } catch (IOException ignored) {}
        });
        Thread errReader = new Thread(() -> {
            try (BufferedReader br = new BufferedReader(new InputStreamReader(targetProc.getErrorStream(), StandardCharsets.UTF_8))) {
                char[] buf = new char[1024];
                int n;
                while ((n = br.read(buf)) != -1) targetErr.append(buf, 0, n);
            } catch (IOException ignored) {}
        });
        outReader.start();
        errReader.start();

        EventRequestManager erm = vm.eventRequestManager();
        ClassPrepareRequest cpr = erm.createClassPrepareRequest();
        cpr.addClassFilter(mainClass);
        cpr.enable();

        List<String> stepsJson = new ArrayList<>();
        Map<String, Map<String, String>> prevVars = new HashMap<>();
        int lastOutLen = 0;
        boolean truncated = false;
        boolean running = true;

        EventQueue eq = vm.eventQueue();
        while (running) {
            EventSet es = eq.remove(5000);
            if (es == null) break;
            for (Event ev : es) {
                if (ev instanceof VMDeathEvent || ev instanceof VMDisconnectEvent) {
                    running = false;
                } else if (ev instanceof ClassPrepareEvent cpe) {
                    StepRequest sr = erm.createStepRequest(cpe.thread(), StepRequest.STEP_LINE, StepRequest.STEP_INTO);
                    sr.addClassFilter(mainClass);
                    sr.enable();
                } else if (ev instanceof StepEvent se) {
                    if (stepsJson.size() >= maxSteps) {
                        truncated = true;
                        erm.deleteEventRequests(erm.stepRequests());
                        break;
                    }
                    ThreadReference tr = se.thread();
                    Location loc = se.location();
                    String methodName = loc.method().name();
                    int line = loc.lineNumber();
                    List<StackFrame> frames = tr.frames();
                    String frameKey = methodName + ":" + frames.size();
                    Map<String, String> prev = prevVars.getOrDefault(frameKey, Collections.emptyMap());
                    Map<String, String> currMap = new LinkedHashMap<>();

                    StringBuilder varsJson = new StringBuilder("{");
                    boolean firstVar = true;
                    if (!frames.isEmpty()) {
                        StackFrame top = frames.get(0);
                        try {
                            for (LocalVariable lv : top.visibleVariables()) {
                                Value val = top.getValue(lv);
                                String valStr = formatValue(val);
                                String typeName = lv.typeName();
                                currMap.put(lv.name(), valStr);
                                boolean changed = !prev.containsKey(lv.name()) || !prev.get(lv.name()).equals(valStr);
                                if (!firstVar) varsJson.append(",");
                                firstVar = false;
                                varsJson.append("\\"").append(esc(lv.name())).append("\\":{")
                                    .append("\\"name\\":\\"").append(esc(lv.name())).append("\\",")
                                    .append(prev.containsKey(lv.name()) ? "\\"previous\\":\\"" + esc(prev.get(lv.name())) + "\\"," : "")
                                    .append("\\"current\\":\\"").append(esc(valStr)).append("\\",")
                                    .append("\\"type\\":\\"").append(esc(typeName)).append("\\",")
                                    .append("\\"changed\\":").append(changed)
                                    .append("}");
                            }
                        } catch (AbsentInformationException ignored) {}
                    }
                    varsJson.append("}");
                    prevVars.put(frameKey, currMap);

                    StringBuilder stackJson = new StringBuilder("[");
                    int stackIdx = 0;
                    for (int fi = frames.size() - 1; fi >= 0; fi--) {
                        StackFrame sf = frames.get(fi);
                        if (!sf.location().declaringType().name().equals(mainClass)) continue;
                        if (stackIdx++ > 0) stackJson.append(",");
                        stackJson.append("{\\"functionName\\":\\"").append(esc(sf.location().method().name()))
                            .append("\\",\\"line\\":").append(sf.location().lineNumber())
                            .append(",\\"locals\\":{}}");
                    }
                    stackJson.append("]");

                    String currentOut = targetOut.toString();
                    String delta = currentOut.substring(Math.min(lastOutLen, currentOut.length()));
                    lastOutLen = currentOut.length();

                    stepsJson.add("{\\"stepIndex\\":" + stepsJson.size()
                        + ",\\"line\\":" + line
                        + ",\\"event\\":\\"STEP\\""
                        + ",\\"functionName\\":\\"" + esc(methodName) + "\\""
                        + ",\\"callStack\\":" + stackJson
                        + ",\\"variables\\":" + varsJson
                        + ",\\"stdoutDelta\\":\\"" + esc(delta) + "\\"}");
                }
            }
            es.resume();
        }

        int exitCode = targetProc.waitFor();
        outReader.join(1000);
        errReader.join(1000);

        System.out.println("__CODEDRISHTI_TRACE_START__");
        System.out.println("{"
            + "\\"steps\\":[" + String.join(",", stepsJson) + "],"
            + "\\"truncated\\":" + truncated + ","
            + "\\"stdout\\":\\"" + esc(targetOut.toString()) + "\\","
            + "\\"stderr\\":\\"" + esc(targetErr.toString()) + "\\","
            + "\\"exitCode\\":" + exitCode
            + "}");
        System.out.println("__CODEDRISHTI_TRACE_END__");
    }
}
`;

async function ensureCompiledJdiBridge(timeoutMs: number, maxOutputBytes: number): Promise<string> {
  const bridgeDir = path.join(os.tmpdir(), 'codedrishti-jdi-bridge-v1');
  const bridgeClass = path.join(bridgeDir, 'JavaJdiTracer.class');
  const bridgeJava = path.join(bridgeDir, 'JavaJdiTracer.java');

  try {
    await fs.access(bridgeClass);
    return bridgeDir;
  } catch {
    await fs.mkdir(bridgeDir, { recursive: true });
    await fs.writeFile(bridgeJava, JAVA_JDI_BRIDGE, 'utf8');
    const compileBridge = await runSpawnedCommand({
      command: resolveLocalBinary('javac'),
      args: ['JavaJdiTracer.java'],
      cwd: bridgeDir,
      timeoutMs: Math.max(10_000, timeoutMs),
      maxOutputBytes,
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
    });
    if (compileBridge.exitCode !== 0) {
      throw new Error(compileBridge.stderr || 'Failed to compile JavaJdiTracer bridge');
    }
    return bridgeDir;
  }
}

export async function traceJavaExecution(
  code: string,
  stdin = '',
  maxSteps = 500
): Promise<ExecutionTrace> {
  const config = getSandboxConfig();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codedrishti-javatrace-'));
  const mainFile = path.join(tempDir, 'Main.java');
  const bridgeFile = path.join(tempDir, 'JavaJdiTracer.java');

  try {
    await fs.writeFile(mainFile, code, 'utf8');

    if (config.mode === 'docker') {
      await fs.writeFile(bridgeFile, JAVA_JDI_BRIDGE, 'utf8');
      const cmd = `cp /src/Main.java /work/Main.java && cp /src/JavaJdiTracer.java /work/JavaJdiTracer.java && javac -g /work/Main.java && javac /work/JavaJdiTracer.java && java -cp /work JavaJdiTracer /work Main ${maxSteps}`;
      const run = await runSpawnedCommand({
        command: 'docker',
        args: [
          'run', '--rm', '-i', '--network=none', '--user', '65534:65534',
          '--read-only', '--tmpfs', '/tmp:rw,noexec,nosuid,size=64m',
          '--tmpfs', '/work:rw,exec,nosuid,size=64m',
          `--memory=${config.memoryLimitMb}m`, '--cpus=0.5', '--pids-limit=64',
          '--cap-drop=ALL', '--security-opt=no-new-privileges',
          '-v', `${tempDir}:/src:ro`, config.dockerImage, 'sh', '-c', cmd,
        ],
        cwd: tempDir,
        stdin,
        timeoutMs: config.timeoutMs + 8000,
        maxOutputBytes: 1_048_576,
      });
      return parseJavaTraceOutput(run, maxSteps, config.mode);
    }

    // Local restricted mode using JDK 21
    const [compileUser, bridgeDir] = await Promise.all([
      runSpawnedCommand({
        command: resolveLocalBinary('javac'),
        args: ['-g', 'Main.java'],
        cwd: tempDir,
        timeoutMs: Math.max(8000, config.timeoutMs),
        maxOutputBytes: config.maxOutputBytes,
        env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
      }),
      ensureCompiledJdiBridge(config.timeoutMs, config.maxOutputBytes),
    ]);

    if (compileUser.exitCode !== 0) {
      return {
        language: 'java',
        steps: [],
        totalSteps: 0,
        truncated: false,
        maxStepsLimit: maxSteps,
        recursionTree: [],
        tracerBackend: 'jdi',
        executionResult: {
          success: false,
          status: 'COMPILE_ERROR',
          stdout: '',
          stderr: compileUser.stderr,
          compileOutput: compileUser.stderr,
          exitCode: compileUser.exitCode,
          durationMs: compileUser.durationMs,
          memoryKb: 0,
          timedOut: compileUser.timedOut,
          truncated: false,
          sandboxMode: 'local-restricted',
        },
      };
    }

    const run = await runSpawnedCommand({
      command: resolveLocalBinary('java'),
      args: ['-cp', `${tempDir}${path.delimiter}${bridgeDir}`, 'JavaJdiTracer', tempDir, 'Main', String(maxSteps)],
      cwd: tempDir,
      stdin,
      timeoutMs: config.timeoutMs + 8000,
      maxOutputBytes: 1_048_576,
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
    });

    return parseJavaTraceOutput(run, maxSteps, 'local-restricted');
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

function parseJavaTraceOutput(
  run: { stdout: string; stderr: string; exitCode: number | null; timedOut: boolean; truncated: boolean; durationMs: number },
  maxSteps: number,
  sandboxMode: 'docker' | 'local-restricted'
): ExecutionTrace {
  const match = run.stdout.match(/__CODEDRISHTI_TRACE_START__\s*([\s\S]*?)\s*__CODEDRISHTI_TRACE_END__/);
  if (!match) {
    return {
      language: 'java',
      steps: [],
      totalSteps: 0,
      truncated: false,
      maxStepsLimit: maxSteps,
      recursionTree: [],
      tracerBackend: 'jdi',
      executionResult: {
        success: false,
        status: run.timedOut ? 'TIMEOUT' : 'COMPILE_ERROR',
        stdout: run.stdout,
        stderr: run.stderr,
        compileOutput: run.stderr,
        exitCode: run.exitCode,
        durationMs: run.durationMs,
        memoryKb: 0,
        timedOut: run.timedOut,
        truncated: run.truncated,
        sandboxMode,
      },
    };
  }

  const parsed = JSON.parse(match[1]) as {
    steps: TraceStep[];
    truncated: boolean;
    stdout: string;
    stderr: string;
    exitCode: number;
  };

  const recursionTree: RecursionNode[] = [];
  let prevDepth = 0;
  for (const s of parsed.steps) {
    const depth = s.callStack.length;
    if (depth > prevDepth) {
      recursionTree.push({
        id: `j-${s.stepIndex}`,
        parentId: recursionTree.length > 0 ? recursionTree[recursionTree.length - 1].id : null,
        functionName: s.functionName,
        args: Object.entries(s.variables)
          .map(([k, v]) => `${k}=${(v as VariableDelta).current}`)
          .join(', ')
          .slice(0, 100),
        callStep: s.stepIndex,
        depth,
      });
    }
    prevDepth = depth;
  }

  return {
    language: 'java',
    steps: parsed.steps,
    totalSteps: parsed.steps.length,
    truncated: parsed.truncated,
    maxStepsLimit: maxSteps,
    recursionTree,
    tracerBackend: 'jdi',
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
      sandboxMode,
    },
  };
}
