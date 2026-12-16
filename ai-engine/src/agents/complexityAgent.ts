import type { ASTSummary, ComplexityReport, SupportedLanguage } from '@codedrishti/shared';
import type { DeterministicComplexityAnalysis } from '@codedrishti/code-engine';
import type { LLMProvider } from '../providers/llmProvider.js';
import { numberSourceLines, SYSTEM_PROMPTS } from '../prompts/systemPrompts.js';
import { ComplexityLLMExplanationSchema } from '../schemas/agentSchemas.js';

export async function runComplexityAgent(params: {
  provider: LLMProvider;
  language: SupportedLanguage;
  code: string;
  ast: ASTSummary;
  deterministic: DeterministicComplexityAnalysis;
}): Promise<{ result: ComplexityReport; tokensUsed: number }> {
  const userPrompt = `Language: ${params.language}
Deterministic Static Analysis Signals (computed by Tree-sitter analyzer):
${JSON.stringify(params.deterministic, null, 2)}

Numbered Source Code:
\`\`\`${params.language}
${numberSourceLines(params.code)}
\`\`\`

Review the deterministic signals above. Provide best/average/worst time complexity, auxiliary/total/recursionStack space complexity, explanation, assumptions, confidence, and uncertaintyWarning (required if deterministic confidence is MEDIUM or LOW).`;

  const res = await params.provider.generateStructured({
    schema: ComplexityLLMExplanationSchema,
    systemPrompt: SYSTEM_PROMPTS.complexity,
    userPrompt,
  });

  // Never let LLM overclaim HIGH confidence when deterministic static analysis flagged uncertainty
  let finalConfidence = res.data.confidence;
  let finalWarning = res.data.uncertaintyWarning;
  if (params.deterministic.confidence === 'LOW') {
    finalConfidence = 'LOW';
    finalWarning = finalWarning || params.deterministic.uncertaintyWarning;
  } else if (params.deterministic.confidence === 'MEDIUM' && finalConfidence === 'HIGH') {
    finalConfidence = 'MEDIUM';
    finalWarning = finalWarning || params.deterministic.uncertaintyWarning;
  }

  return {
    result: {
      timeComplexity: res.data.timeComplexity,
      spaceComplexity: res.data.spaceComplexity,
      deterministicSignals: params.deterministic.signals,
      explanation: res.data.explanation,
      assumptions: Array.from(new Set([...params.deterministic.assumptions, ...res.data.assumptions])),
      confidence: finalConfidence,
      uncertaintyWarning: finalWarning,
    },
    tokensUsed: res.tokensUsed,
  };
}
