import { describe, expect, it } from 'vitest';
import { executeCodeInSandbox, runDryRunTrace } from '@codedrishti/execution-service';

describe('Real Sandbox Execution & Execution-Based Dry-Run Tracing', () => {
  it('executes Python code with custom stdin and captures real sys.settrace variable deltas', async () => {
    process.env.EXECUTION_MODE = 'local-restricted';
    const pyCode = `
n = int(input().strip())
total = 0
for i in range(1, n + 1):
    total += i
print("SUM:", total)
`;
    const execRes = await executeCodeInSandbox('python', pyCode, '4\n');
    expect(execRes.success).toBe(true);
    expect(execRes.stdout.trim()).toBe('SUM: 10');

    const trace = await runDryRunTrace('python', pyCode, '4\n');
    expect(trace.tracerBackend).toBe('sys.settrace');
    expect(trace.executionResult.stdout.trim()).toBe('SUM: 10');
    expect(trace.totalSteps).toBeGreaterThan(5);
    const totalValues = trace.steps
      .map((s) => s.variables.total?.current)
      .filter((v): v is string => v !== undefined);
    expect(totalValues).toContain('0');
    expect(totalValues).toContain('10');
  });

  it('executes JavaScript code and captures Node Inspector trace steps', async () => {
    process.env.EXECUTION_MODE = 'local-restricted';
    const jsCode = `
function add(a, b) {
  return a + b;
}
let res = add(3, 7);
console.log("RES:", res);
`;
    const execRes = await executeCodeInSandbox('javascript', jsCode, '');
    expect(execRes.success).toBe(true);
    expect(execRes.stdout.trim()).toBe('RES: 10');

    const trace = await runDryRunTrace('javascript', jsCode, '');
    expect(trace.tracerBackend).toBe('node-inspector');
    expect(trace.executionResult.stdout.trim()).toBe('RES: 10');
    expect(trace.totalSteps).toBeGreaterThan(0);
  });

  it('compiles and executes Java 21 code with JDI dry-run tracing', async () => {
    process.env.EXECUTION_MODE = 'local-restricted';
    const javaCode = `
public class Main {
    public static int sumTo(int n) {
        int s = 0;
        for (int i = 1; i <= n; i++) {
            s += i;
        }
        return s;
    }
    public static void main(String[] args) {
        System.out.println("JAVA:" + sumTo(4));
    }
}
`;
    const execRes = await executeCodeInSandbox('java', javaCode, '');
    expect(execRes.success).toBe(true);
    expect(execRes.stdout.trim()).toBe('JAVA:10');

    const trace = await runDryRunTrace('java', javaCode, '');
    expect(trace.tracerBackend).toBe('jdi');
    expect(trace.executionResult.stdout.trim()).toBe('JAVA:10');
    expect(trace.totalSteps).toBeGreaterThan(0);
  });
});
