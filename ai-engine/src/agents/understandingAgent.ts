import type { ASTSummary, SupportedLanguage } from '@codedrishti/shared';
import type { LLMProvider } from '../providers/llmProvider.js';
import { numberSourceLines, SYSTEM_PROMPTS } from '../prompts/systemPrompts.js';
import { UnderstandingOutputSchema } from '../schemas/agentSchemas.js';
import { z } from 'zod';

export type UnderstandingOutput = z.infer<typeof UnderstandingOutputSchema>;

export async function runUnderstandingAgent(params: {
  provider: LLMProvider;
  language: SupportedLanguage;
  code: string;
  ast: ASTSummary;
}): Promise<{ result: UnderstandingOutput; tokensUsed: number }> {
  const userPrompt = `Language: ${params.language}
AST Summary:
- Functions: ${params.ast.functions.map((f) => `${f.name}(lines ${f.range.start.row}-${f.range.end.row}, recursive=${f.isRecursive})`).join(', ') || 'none'}
- Loops: ${params.ast.loops.length} (maxDepth=${params.ast.maxLoopDepth})
- Syntax Errors: ${params.ast.syntaxErrors.length}

Numbered Source Code:
\`\`\`${params.language}
${numberSourceLines(params.code)}
\`\`\``;

  const res = await params.provider.generateStructured({
    schema: UnderstandingOutputSchema,
    systemPrompt: SYSTEM_PROMPTS.understanding,
    userPrompt,
  });

  return { result: res.data, tokensUsed: res.tokensUsed };
}
