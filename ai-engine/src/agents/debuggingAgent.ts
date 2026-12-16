import {
  DebugReportSchema,
  type ASTSummary,
  type DebugReport,
  type ExecutionResult,
  type ExecutionTrace,
  type SupportedLanguage,
} from '@codedrishti/shared';
import type { LLMProvider } from '../providers/llmProvider.js';
import { numberSourceLines, SYSTEM_PROMPTS } from '../prompts/systemPrompts.js';

export async function runDebuggingAgent(params: {
  provider: LLMProvider;
  language: SupportedLanguage;
  code: string;
  ast: ASTSummary;
  executionResult?: ExecutionResult;
  executionTrace?: ExecutionTrace;
}): Promise<{ result: DebugReport; tokensUsed: number }> {
  const diagnosticsContext = {
    syntaxErrors: params.ast.syntaxErrors,
    executionStatus: params.executionResult?.status,
    compileOutput: params.executionResult?.compileOutput,
    stderr: params.executionResult?.stderr,
    timedOut: params.executionResult?.timedOut,
    traceExceptions:
      params.executionTrace?.steps
        .filter((s) => s.event === 'EXCEPTION' || s.exception)
        .slice(0, 5) ?? [],
  };

  const userPrompt = `Language: ${params.language}
Total Lines: ${params.ast.lineCount}

Confirmed Diagnostics & Runtime Signals:
${JSON.stringify(diagnosticsContext, null, 2)}

Numbered Source Code:
\`\`\`${params.language}
${numberSourceLines(params.code)}
\`\`\`

Analyze syntax errors, compilation/runtime errors, and potential logical edge-case issues. Set confirmed: true ONLY when backed by syntaxErrors, compileOutput, stderr, or traceExceptions; set confirmed: false for suspected logical issues.`;

  const res = await params.provider.generateStructured({
    schema: DebugReportSchema,
    systemPrompt: SYSTEM_PROMPTS.debugging,
    userPrompt,
  });

  return { result: res.data, tokensUsed: res.tokensUsed };
}
