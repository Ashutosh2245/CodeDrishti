import { z } from 'zod';

export const SupportedLanguageSchema = z.enum(['java', 'python', 'cpp', 'javascript']);
export const ExplanationLevelSchema = z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']);
export const LanguageModeSchema = z.enum(['ENGLISH', 'HINGLISH']);
export const AgentTaskSchema = z.enum([
  'understand',
  'explain',
  'dryRun',
  'complexity',
  'optimize',
  'debug',
]);

export const CodeInputSchema = z.object({
  language: SupportedLanguageSchema,
  code: z.string().min(1, 'Source code is required').max(100_000, 'Code exceeds 100KB limit'),
  stdin: z.string().max(32_000, 'Stdin exceeds 32KB limit').optional().default(''),
  projectId: z.string().uuid().optional(),
});

export const ExplainRequestSchema = CodeInputSchema.extend({
  level: ExplanationLevelSchema.default('INTERMEDIATE'),
  languageMode: LanguageModeSchema.default('ENGLISH'),
  selectedLine: z.number().int().positive().optional(),
  selectedSnippet: z.string().max(10_000).optional(),
});

export const AnalyzeRequestSchema = CodeInputSchema.extend({
  level: ExplanationLevelSchema.default('INTERMEDIATE'),
  languageMode: LanguageModeSchema.default('ENGLISH'),
  tasks: z.array(AgentTaskSchema).min(1).optional(),
  includeExecution: z.boolean().optional().default(false),
  includeDryRun: z.boolean().optional().default(false),
});

export const LineExplanationSchema = z.object({
  line: z.number().int().positive(),
  code: z.string(),
  explanation: z.string(),
  whyNecessary: z.string(),
  concept: z.string().optional(),
});

export const ExplanationReportSchema = z.object({
  overview: z.string(),
  level: ExplanationLevelSchema,
  languageMode: LanguageModeSchema,
  lineByLine: z.array(LineExplanationSchema),
  functions: z.array(
    z.object({
      name: z.string(),
      lineStart: z.number().int().positive(),
      summary: z.string(),
      interactions: z.string(),
    })
  ),
  dataStructuresUsed: z.array(z.string()),
  algorithmPattern: z.string(),
  selectedLineDetail: z
    .object({
      line: z.number().int().positive(),
      explanation: z.string(),
      contextImpact: z.string(),
    })
    .optional(),
});

export const ComplexityReportSchema = z.object({
  timeComplexity: z.object({
    best: z.string(),
    average: z.string(),
    worst: z.string(),
  }),
  spaceComplexity: z.object({
    auxiliary: z.string(),
    total: z.string(),
    recursionStack: z.string(),
  }),
  deterministicSignals: z.object({
    maxLoopDepth: z.number().int().nonnegative(),
    hasRecursion: z.boolean(),
    recursiveFunctions: z.array(z.string()),
    logarithmicIndicators: z.array(z.string()),
    sortingOrHashingIndicators: z.array(z.string()),
    heuristicsEstimate: z.string(),
  }),
  explanation: z.string(),
  assumptions: z.array(z.string()),
  confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']),
  uncertaintyWarning: z.string().optional(),
});

export const DebugIssueSchema = z.object({
  category: z.enum([
    'SYNTAX_ERROR',
    'COMPILATION_ERROR',
    'RUNTIME_ERROR',
    'LOGICAL_CANDIDATE',
    'NULL_REFERENCE',
    'INDEX_OUT_OF_BOUNDS',
    'DIVISION_BY_ZERO',
    'INFINITE_LOOP_RISK',
    'DSA_MISTAKE',
  ]),
  confirmed: z.boolean(),
  line: z.number().int().nonnegative(),
  description: z.string(),
  rootCause: z.string(),
  suggestedFix: z.string(),
});

export const DebugReportSchema = z.object({
  summary: z.string(),
  issues: z.array(DebugIssueSchema),
  correctedCode: z.string().optional(),
  edgeCasesToTest: z.array(z.string()),
});

export const OptimizationLLMOutputSchema = z.object({
  originalComplexity: z.string(),
  optimizedComplexity: z.string(),
  originalSpace: z.string(),
  optimizedSpace: z.string(),
  categories: z.array(z.string()),
  optimizedCode: z.string(),
  tradeoffs: z.array(z.string()),
  explanation: z.string(),
  edgeCaseInputs: z.array(z.object({ name: z.string(), stdin: z.string() })).default([]),
});

export const ChatMessageRequestSchema = z.object({
  conversationId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  message: z.string().min(1).max(4000),
  language: SupportedLanguageSchema,
  code: z.string().min(1).max(100_000),
  selectedLine: z.number().int().positive().optional(),
  selectedFunction: z.string().max(200).optional(),
  level: ExplanationLevelSchema.default('INTERMEDIATE'),
  languageMode: LanguageModeSchema.default('ENGLISH'),
});
