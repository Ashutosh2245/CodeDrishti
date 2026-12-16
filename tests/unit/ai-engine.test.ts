import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  AIProviderNotConfiguredError,
  executeMultiAgentPipeline,
  getLLMProvider,
  runValidationAgent,
  type LLMProvider,
} from '@codedrishti/ai-engine';
import { analyzeDeterministicComplexity, parseAndAnalyzeAST } from '@codedrishti/code-engine';

class MockStructuredProvider implements LLMProvider {
  public readonly providerName = 'mock';
  public readonly modelName = 'mock-eval';

  async generateStructured<T>(params: {
    schema: z.ZodType<T>;
    systemPrompt: string;
    userPrompt: string;
  }) {
    if (params.systemPrompt.includes('Code Understanding Agent')) {
      return {
        data: params.schema.parse({
          purpose: 'Computes factorial recursively.',
          inputsOutputs: 'Takes integer n, returns n!.',
          keySteps: ['Check base case n <= 1', 'Multiply n by fact(n - 1)'],
        }),
        tokensUsed: 42,
        provider: 'mock',
        model: 'mock-eval',
      };
    }

    if (params.systemPrompt.includes('AI Code Explanation Agent')) {
      return {
        data: params.schema.parse({
          overview: 'Recursive factorial function.',
          level: 'INTERMEDIATE',
          languageMode: 'ENGLISH',
          lineByLine: [
            {
              line: 1,
              code: 'def fact(n):',
              explanation: 'Defines recursive function fact.',
              whyNecessary: 'Entrypoint for recursion.',
              concept: 'Recursion',
            },
            {
              line: 999, // Deliberately out-of-range to test ValidationAgent hallucination filter!
              code: 'ghost()',
              explanation: 'Hallucinated line.',
              whyNecessary: 'Should be filtered by validation agent.',
            },
          ],
          functions: [
            { name: 'fact', lineStart: 1, summary: 'Computes n!', interactions: 'Calls itself' },
          ],
          dataStructuresUsed: ['Call Stack'],
          algorithmPattern: 'Linear Recursion',
        }),
        tokensUsed: 80,
        provider: 'mock',
        model: 'mock-eval',
      };
    }

    if (params.systemPrompt.includes('Complexity Analyzer Agent')) {
      return {
        data: params.schema.parse({
          timeComplexity: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' },
          spaceComplexity: { auxiliary: 'O(n)', total: 'O(n)', recursionStack: 'O(n)' },
          explanation: 'Makes n recursive calls.',
          assumptions: ['n >= 0'],
          confidence: 'HIGH',
        }),
        tokensUsed: 55,
        provider: 'mock',
        model: 'mock-eval',
      };
    }

    throw new Error('Unexpected agent prompt in mock');
  }

  async streamChat() {
    return { fullText: 'Mock tutor reply', tokensUsed: 10 };
  }
}

describe('AI Engine, LangGraph Routing & Anti-Hallucination Validation', () => {
  it('throws AIProviderNotConfiguredError when no API keys exist instead of faking responses', () => {
    const prevGemini = process.env.GEMINI_API_KEY;
    const prevOpenAI = process.env.OPENAI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    expect(() => getLLMProvider()).toThrow(AIProviderNotConfiguredError);

    if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
    if (prevOpenAI !== undefined) process.env.OPENAI_API_KEY = prevOpenAI;
  });

  it('executes conditional LangGraph agents and strips out-of-bounds hallucinated lines in ValidationAgent', async () => {
    const code = `def fact(n):\n    if n <= 1:\n        return 1\n    return n * fact(n - 1)\nprint(fact(4))`;
    const ast = await parseAndAnalyzeAST(code, 'python');
    const det = analyzeDeterministicComplexity(code, ast);

    const res = await executeMultiAgentPipeline({
      provider: new MockStructuredProvider(),
      language: 'python',
      code,
      level: 'INTERMEDIATE',
      languageMode: 'ENGLISH',
      requestedTasks: ['understand', 'explain', 'complexity'],
      ast,
      deterministicComplexity: det,
    });

    expect(res.understanding.purpose).toContain('factorial');
    expect(res.explanation?.lineByLine.length).toBe(1);
    expect(res.explanation?.lineByLine[0].line).toBe(1);
    expect(res.validationWarnings.some((w) => w.includes('out-of-range'))).toBe(true);
    // Deterministic confidence was MEDIUM due to recursion, so ComplexityAgent must not overclaim HIGH
    expect(res.complexity?.confidence).toBe('MEDIUM');
    expect(res.agentMetrics.some((m) => m.agentName === 'OptimizationAgent')).toBe(false);
  });

  it('flags unverified optimizations in ValidationAgent', async () => {
    const ast = await parseAndAnalyzeAST('x = 1', 'python');
    const audit = runValidationAgent({
      ast,
      optimization: {
        originalComplexity: 'O(n^2)',
        optimizedComplexity: 'O(n)',
        originalSpace: 'O(1)',
        optimizedSpace: 'O(n)',
        categories: ['Algorithmic'],
        optimizedCode: 'x = 1',
        tradeoffs: [],
        explanation: 'Uses set',
        validationStatus: 'NOT_VERIFIED',
        validationSummary: 'Not verified',
        testResults: [],
      },
    });
    expect(audit.warnings.some((w) => w.includes('NOT_VERIFIED'))).toBe(true);
  });
});
