import {
  OptimizationLLMOutputSchema,
  type ASTSummary,
  type ExecutionResult,
  type OptimizationReport,
  type OptimizationTestCaseResult,
  type OptimizationValidationStatus,
  type SupportedLanguage,
} from '@codedrishti/shared';
import type { LLMProvider } from '../providers/llmProvider.js';
import { numberSourceLines, SYSTEM_PROMPTS } from '../prompts/systemPrompts.js';

export type SandboxExecuteFn = (
  language: SupportedLanguage,
  code: string,
  stdin: string
) => Promise<ExecutionResult>;

export async function runOptimizerAgent(params: {
  provider: LLMProvider;
  language: SupportedLanguage;
  code: string;
  stdin?: string;
  ast: ASTSummary;
  executeInSandbox?: SandboxExecuteFn;
}): Promise<{ result: OptimizationReport; tokensUsed: number }> {
  const userPrompt = `Language: ${params.language}
AST Summary: maxLoopDepth=${params.ast.maxLoopDepth}, hasRecursion=${params.ast.hasRecursion}, functions=${params.ast.functions.map((f) => f.name).join(', ')}
Sample Stdin: ${JSON.stringify(params.stdin ?? '')}

Numbered Source Code:
\`\`\`${params.language}
${numberSourceLines(params.code)}
\`\`\`

Generate an optimized version in ${params.language} plus 3-5 edgeCaseInputs ({ name, stdin }) to verify semantic equivalence.`;

  const res = await params.provider.generateStructured({
    schema: OptimizationLLMOutputSchema,
    systemPrompt: SYSTEM_PROMPTS.optimizer,
    userPrompt,
  });

  const data = res.data;
  const testResults: OptimizationTestCaseResult[] = [];
  let validationStatus: OptimizationValidationStatus = 'NOT_VERIFIED';
  let validationSummary =
    'Sandbox verification executor was not provided; optimization is marked NOT_VERIFIED.';

  if (params.executeInSandbox) {
    const cases: Array<{ name: string; stdin: string }> = [
      { name: 'Provided Input', stdin: params.stdin ?? '' },
      ...(data.edgeCaseInputs ?? []).slice(0, 5),
    ];

    let passedCount = 0;
    let compiledSuccessfully = true;

    for (const tc of cases) {
      const [origExec, optExec] = await Promise.all([
        params.executeInSandbox(params.language, params.code, tc.stdin),
        params.executeInSandbox(params.language, data.optimizedCode, tc.stdin),
      ]);

      if (optExec.status === 'COMPILE_ERROR' || optExec.status === 'INTERNAL_ERROR') {
        compiledSuccessfully = false;
      }

      const matched =
        origExec.success &&
        optExec.success &&
        origExec.stdout.trim() === optExec.stdout.trim();

      if (matched) passedCount += 1;

      testResults.push({
        name: tc.name,
        stdin: tc.stdin,
        originalStdout: origExec.stdout,
        optimizedStdout: optExec.stdout,
        matched,
        originalTimeMs: origExec.durationMs,
        optimizedTimeMs: optExec.durationMs,
        error: !optExec.success
          ? optExec.compileOutput || optExec.stderr || optExec.status
          : !origExec.success
          ? `Original failed: ${origExec.stderr || origExec.status}`
          : matched
          ? undefined
          : 'Output mismatch between original and optimized implementations',
      });
    }

    if (!compiledSuccessfully) {
      validationStatus = 'NOT_VERIFIED';
      validationSummary = 'Optimized code failed compilation or runtime startup in sandbox.';
    } else if (passedCount === cases.length && cases.length > 0) {
      validationStatus = 'VERIFIED';
      validationSummary = `All ${cases.length}/${cases.length} compiled and passed output equivalence checks.`;
    } else if (passedCount > 0) {
      validationStatus = 'PARTIALLY_VERIFIED';
      validationSummary = `${passedCount}/${cases.length} test cases matched; inspect mismatches before adopting.`;
    } else {
      validationStatus = 'NOT_VERIFIED';
      validationSummary = `0/${cases.length} test cases matched original output.`;
    }
  }

  return {
    result: {
      originalComplexity: data.originalComplexity,
      optimizedComplexity: data.optimizedComplexity,
      originalSpace: data.originalSpace,
      optimizedSpace: data.optimizedSpace,
      categories: data.categories,
      optimizedCode: data.optimizedCode,
      tradeoffs: data.tradeoffs,
      explanation: data.explanation,
      validationStatus,
      validationSummary,
      testResults,
    },
    tokensUsed: res.tokensUsed,
  };
}
