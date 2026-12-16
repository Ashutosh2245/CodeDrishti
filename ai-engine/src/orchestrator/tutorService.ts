import type {
  ASTSummary,
  ExplanationLevel,
  LanguageMode,
  SupportedLanguage,
} from '@codedrishti/shared';
import type { ChatTurn, LLMProvider } from '../providers/llmProvider.js';
import {
  buildLanguageModeInstruction,
  buildLevelInstruction,
  numberSourceLines,
  SYSTEM_PROMPTS,
} from '../prompts/systemPrompts.js';
import {
  DSALearningResponseSchema,
  InterviewQuestionsSchema,
} from '../schemas/agentSchemas.js';
import { z } from 'zod';

export type DSALearningResponse = z.infer<typeof DSALearningResponseSchema>;
export type InterviewQuestionsResponse = z.infer<typeof InterviewQuestionsSchema>;

function buildCompactCodeContext(params: {
  language: SupportedLanguage;
  code: string;
  ast?: ASTSummary;
  selectedLine?: number;
  selectedFunction?: string;
  includeFullCode: boolean;
}): string {
  const focusNote = [
    params.selectedLine ? `Selected Line: ${params.selectedLine}` : null,
    params.selectedFunction ? `Selected Function: ${params.selectedFunction}` : null,
  ]
    .filter(Boolean)
    .join(' | ');

  if (params.includeFullCode) {
    return `${focusNote ? `${focusNote}\n` : ''}Language: ${params.language}
Source Code:
\`\`\`${params.language}
${numberSourceLines(params.code)}
\`\`\``;
  }

  // Context compaction for follow-up turns: send AST summary + +/- 8 lines around selectedLine instead of repeating whole file
  const lines = params.code.split(/\r?\n/);
  const center = params.selectedLine ?? 1;
  const start = Math.max(1, center - 8);
  const end = Math.min(lines.length, center + 8);
  const slice = lines
    .slice(start - 1, end)
    .map((l, idx) => `${start + idx}: ${l}`)
    .join('\n');

  return `${focusNote ? `${focusNote}\n` : ''}Language: ${params.language} (${lines.length} lines total)
Functions: ${params.ast?.functions.map((f) => `${f.name}@L${f.range.start.row}`).join(', ') || 'top-level'}
Relevant Window (L${start}-L${end}):
\`\`\`${params.language}
${slice}
\`\`\``;
}

export async function streamTutorReply(params: {
  provider: LLMProvider;
  language: SupportedLanguage;
  code: string;
  ast?: ASTSummary;
  selectedLine?: number;
  selectedFunction?: string;
  level: ExplanationLevel;
  languageMode: LanguageMode;
  history: ChatTurn[];
  userMessage: string;
  onChunk: (delta: string) => void;
}): Promise<{ fullText: string; tokensUsed: number }> {
  const isFirstTurn = params.history.length === 0;
  const codeContext = buildCompactCodeContext({
    language: params.language,
    code: params.code,
    ast: params.ast,
    selectedLine: params.selectedLine,
    selectedFunction: params.selectedFunction,
    includeFullCode: isFirstTurn || params.code.length < 1800,
  });

  const systemPrompt = `${SYSTEM_PROMPTS.tutor}
${buildLevelInstruction(params.level)}
${buildLanguageModeInstruction(params.languageMode)}`;

  const promptWithContext = `${codeContext}\n\nUser Question: ${params.userMessage}`;
  const turns: ChatTurn[] = [
    ...params.history.slice(-10),
    { role: 'user', content: promptWithContext },
  ];

  return params.provider.streamChat({
    systemPrompt,
    history: turns,
    onChunk: params.onChunk,
  });
}

export async function runDSALearningBreakdown(params: {
  provider: LLMProvider;
  topic: string;
  language: SupportedLanguage;
  code: string;
  level: ExplanationLevel;
  languageMode: LanguageMode;
}): Promise<{ result: DSALearningResponse; tokensUsed: number }> {
  const systemPrompt = `You are a DSA & Coding Interview Mentor in CodeDrishti.
${buildLevelInstruction(params.level)}
${buildLanguageModeInstruction(params.languageMode)}
Return strict JSON matching DSALearningResponseSchema with bruteForceApproach, optimizedApproach, dataStructures, algorithmSteps, dryRunWalkthrough, edgeCases, and interviewFollowUps.`;

  const userPrompt = `DSA Topic: ${params.topic}
Language: ${params.language}
Submitted Code:
\`\`\`${params.language}
${numberSourceLines(params.code)}
\`\`\``;

  const res = await params.provider.generateStructured({
    schema: DSALearningResponseSchema,
    systemPrompt,
    userPrompt,
  });

  return { result: res.data, tokensUsed: res.tokensUsed };
}

export async function generateInterviewQuestions(params: {
  provider: LLMProvider;
  language: SupportedLanguage;
  code: string;
  level: ExplanationLevel;
}): Promise<{ result: InterviewQuestionsResponse; tokensUsed: number }> {
  const systemPrompt = `You are a Senior Technical Interviewer at a top software company.
Generate targeted interview questions strictly grounded in the candidate's submitted code.
Return JSON with: codeExplanationQuestions, complexityQuestions, edgeCaseQuestions, followUpQuestions, alternativeApproachQuestions.`;

  const userPrompt = `Difficulty/Level: ${params.level}
Language: ${params.language}
Candidate Code:
\`\`\`${params.language}
${numberSourceLines(params.code)}
\`\`\``;

  const res = await params.provider.generateStructured({
    schema: InterviewQuestionsSchema,
    systemPrompt,
    userPrompt,
  });

  return { result: res.data, tokensUsed: res.tokensUsed };
}
