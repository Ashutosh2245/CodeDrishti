import {
  ExplanationReportSchema,
  type ASTSummary,
  type ExplanationLevel,
  type ExplanationReport,
  type LanguageMode,
  type SupportedLanguage,
} from '@codedrishti/shared';
import type { LLMProvider } from '../providers/llmProvider.js';
import {
  buildLanguageModeInstruction,
  buildLevelInstruction,
  numberSourceLines,
  SYSTEM_PROMPTS,
} from '../prompts/systemPrompts.js';

export async function runExplanationAgent(params: {
  provider: LLMProvider;
  language: SupportedLanguage;
  code: string;
  ast: ASTSummary;
  level: ExplanationLevel;
  languageMode: LanguageMode;
  selectedLine?: number;
  selectedSnippet?: string;
}): Promise<{ result: ExplanationReport; tokensUsed: number }> {
  const levelInstr = buildLevelInstruction(params.level);
  const langInstr = buildLanguageModeInstruction(params.languageMode);

  const selectedContext = params.selectedLine
    ? `\nFOCUS REQUESTED: The user specifically clicked "Explain This Line" for line ${params.selectedLine}${
        params.selectedSnippet ? ` (snippet: \`${params.selectedSnippet}\`)` : ''
      }. Populate "selectedLineDetail" explaining line ${params.selectedLine} using surrounding context.`
    : '';

  const userPrompt = `Language: ${params.language}
Target Level: ${params.level} — ${levelInstr}
Target Language Mode: ${params.languageMode} — ${langInstr}
Total Lines: ${params.ast.lineCount}
${selectedContext}

AST Functions: ${JSON.stringify(params.ast.functions.map((f) => ({ name: f.name, lineStart: f.range.start.row, calls: f.calls })))}
AST Loops: ${JSON.stringify(params.ast.loops.map((l) => ({ type: l.type, depth: l.depth, line: l.range.start.row })))}

Numbered Source Code:
\`\`\`${params.language}
${numberSourceLines(params.code)}
\`\`\`

Return JSON with keys: overview, level ("${params.level}"), languageMode ("${params.languageMode}"), lineByLine (array of {line, code, explanation, whyNecessary, concept}), functions (array of {name, lineStart, summary, interactions}), dataStructuresUsed (string[]), algorithmPattern (string)${params.selectedLine ? ', selectedLineDetail ({line, explanation, contextImpact})' : ''}.`;

  const res = await params.provider.generateStructured({
    schema: ExplanationReportSchema,
    systemPrompt: `${SYSTEM_PROMPTS.explanation}\n${levelInstr}\n${langInstr}`,
    userPrompt,
  });

  return { result: res.data, tokensUsed: res.tokensUsed };
}
