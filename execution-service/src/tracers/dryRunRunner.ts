import type { ExecutionTrace, SupportedLanguage } from '@codedrishti/shared';
import { tracePythonExecution } from './pythonTracer.js';
import { traceJavaScriptExecution } from './nodeInspectorTracer.js';
import { traceJavaExecution } from './javaJdiTracer.js';
import { traceCppExecution } from './gdbMiTracer.js';

export async function runDryRunTrace(
  language: SupportedLanguage,
  code: string,
  stdin = '',
  maxSteps = Number(process.env.EXECUTION_MAX_TRACE_STEPS) || 500
): Promise<ExecutionTrace> {
  const safeMaxSteps = Math.min(1000, Math.max(10, maxSteps));

  switch (language) {
    case 'python':
      return tracePythonExecution(code, stdin, safeMaxSteps);
    case 'javascript':
      return traceJavaScriptExecution(code, stdin, safeMaxSteps);
    case 'java':
      return traceJavaExecution(code, stdin, safeMaxSteps);
    case 'cpp':
      return traceCppExecution(code, stdin, safeMaxSteps);
  }
}
