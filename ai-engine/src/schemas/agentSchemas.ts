import { z } from 'zod';

export const UnderstandingOutputSchema = z.object({
  purpose: z.string(),
  inputsOutputs: z.string(),
  keySteps: z.array(z.string()),
});

export const ComplexityLLMExplanationSchema = z.object({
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
  explanation: z.string(),
  assumptions: z.array(z.string()),
  confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']),
  uncertaintyWarning: z.string().optional(),
});

export const DSALearningResponseSchema = z.object({
  topic: z.string(),
  problemUnderstanding: z.string(),
  bruteForceApproach: z.object({
    summary: z.string(),
    timeComplexity: z.string(),
    spaceComplexity: z.string(),
    codeSnippet: z.string(),
  }),
  optimizedApproach: z.object({
    summary: z.string(),
    timeComplexity: z.string(),
    spaceComplexity: z.string(),
    codeSnippet: z.string(),
  }),
  dataStructures: z.array(z.string()),
  algorithmSteps: z.array(z.string()),
  dryRunWalkthrough: z.array(z.string()),
  edgeCases: z.array(z.string()),
  interviewFollowUps: z.array(z.object({ question: z.string(), hint: z.string() })),
});

export const InterviewQuestionsSchema = z.object({
  codeExplanationQuestions: z.array(z.string()),
  complexityQuestions: z.array(z.string()),
  edgeCaseQuestions: z.array(z.string()),
  followUpQuestions: z.array(z.string()),
  alternativeApproachQuestions: z.array(z.string()),
});
