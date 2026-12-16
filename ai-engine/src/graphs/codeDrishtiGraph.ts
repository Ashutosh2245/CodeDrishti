import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type {
  AgentExecutionMetrics,
  AgentTask,
  ASTSummary,
  CodeQualityScore,
  ComplexityReport,
  DebugReport,
  ExecutionResult,
  ExecutionTrace,
  ExplanationLevel,
  ExplanationReport,
  LanguageMode,
  MultiAgentAnalysisResult,
  OptimizationReport,
  SupportedLanguage,
} from '@codedrishti/shared';
import type { DeterministicComplexityAnalysis } from '@codedrishti/code-engine';
import type { LLMProvider } from '../providers/llmProvider.js';
import { runUnderstandingAgent, type UnderstandingOutput } from '../agents/understandingAgent.js';
import { runExplanationAgent } from '../agents/explanationAgent.js';
import { runComplexityAgent } from '../agents/complexityAgent.js';
import { runOptimizerAgent, type SandboxExecuteFn } from '../agents/optimizerAgent.js';
import { runDebuggingAgent } from '../agents/debuggingAgent.js';
import { runValidationAgent } from '../agents/validationAgent.js';

const MAX_RETRIES = 2;

export const CodeDrishtiStateAnnotation = Annotation.Root({
  language: Annotation<SupportedLanguage>(),
  code: Annotation<string>(),
  stdin: Annotation<string>(),
  level: Annotation<ExplanationLevel>(),
  languageMode: Annotation<LanguageMode>(),
  requestedTasks: Annotation<AgentTask[]>(),
  selectedLine: Annotation<number | undefined>(),
  selectedSnippet: Annotation<string | undefined>(),
  ast: Annotation<ASTSummary>(),
  deterministicComplexity: Annotation<DeterministicComplexityAnalysis>(),
  qualityScore: Annotation<CodeQualityScore | undefined>(),
  executionResult: Annotation<ExecutionResult | undefined>(),
  executionTrace: Annotation<ExecutionTrace | undefined>(),

  understanding: Annotation<UnderstandingOutput | undefined>(),
  explanation: Annotation<ExplanationReport | undefined>(),
  complexity: Annotation<ComplexityReport | undefined>(),
  optimization: Annotation<OptimizationReport | undefined>(),
  debug: Annotation<DebugReport | undefined>(),
  validationWarnings: Annotation<string[]>({
    reducer: (prev, next) => [...prev, ...next],
    default: () => [],
  }),
  agentMetrics: Annotation<AgentExecutionMetrics[]>({
    reducer: (prev, next) => [...prev, ...next],
    default: () => [],
  }),
});

export type CodeDrishtiGraphState = typeof CodeDrishtiStateAnnotation.State;

async function withRetries<T>(
  agentName: string,
  fn: () => Promise<{ result: T; tokensUsed: number }>
): Promise<{ result?: T; metric: AgentExecutionMetrics }> {
  const start = Date.now();
  let retries = 0;
  let lastError = '';

  while (retries <= MAX_RETRIES) {
    try {
      const res = await fn();
      return {
        result: res.result,
        metric: {
          agentName,
          status: 'COMPLETED',
          durationMs: Date.now() - start,
          tokensUsed: res.tokensUsed,
          retries,
        },
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (retries === MAX_RETRIES) break;
      retries += 1;
      await new Promise((r) => setTimeout(r, 250 * retries));
    }
  }

  return {
    metric: {
      agentName,
      status: 'FAILED',
      durationMs: Date.now() - start,
      tokensUsed: 0,
      retries,
      error: lastError,
    },
  };
}

export function buildCodeDrishtiGraph(deps: {
  provider: LLMProvider;
  executeInSandbox?: SandboxExecuteFn;
}) {
  const graph = new StateGraph(CodeDrishtiStateAnnotation)
    .addNode('orchestrator', async (state) => {
      // Normalize requested tasks; never run expensive agents unless requested
      const tasks = new Set<AgentTask>(state.requestedTasks);
      if (tasks.size === 0) {
        tasks.add('understand');
        tasks.add('explain');
      }
      return {
        requestedTasks: Array.from(tasks),
        agentMetrics: [
          {
            agentName: 'OrchestratorAgent',
            status: 'COMPLETED',
            durationMs: 1,
            tokensUsed: 0,
            retries: 0,
          },
        ],
      };
    })
    .addNode('understand', async (state) => {
      const { result, metric } = await withRetries('CodeUnderstandingAgent', () =>
        runUnderstandingAgent({
          provider: deps.provider,
          language: state.language,
          code: state.code,
          ast: state.ast,
        })
      );
      return {
        understanding: result ?? {
          purpose: 'Code analysis completed with fallback summary due to understanding error.',
          inputsOutputs: 'See source code.',
          keySteps: [],
        },
        agentMetrics: [metric],
      };
    })
    .addNode('specialists', async (state) => {
      const tasks = new Set(state.requestedTasks);
      const parallelJobs: Array<Promise<Partial<CodeDrishtiGraphState>>> = [];

      if (tasks.has('explain')) {
        parallelJobs.push(
          withRetries('ExplanationAgent', () =>
            runExplanationAgent({
              provider: deps.provider,
              language: state.language,
              code: state.code,
              ast: state.ast,
              level: state.level,
              languageMode: state.languageMode,
              selectedLine: state.selectedLine,
              selectedSnippet: state.selectedSnippet,
            })
          ).then(({ result, metric }) => ({
            explanation: result,
            agentMetrics: [metric],
          }))
        );
      }

      if (tasks.has('complexity')) {
        parallelJobs.push(
          withRetries('ComplexityAgent', () =>
            runComplexityAgent({
              provider: deps.provider,
              language: state.language,
              code: state.code,
              ast: state.ast,
              deterministic: state.deterministicComplexity,
            })
          ).then(({ result, metric }) => ({
            complexity: result,
            agentMetrics: [metric],
          }))
        );
      }

      if (tasks.has('debug')) {
        parallelJobs.push(
          withRetries('DebuggingAgent', () =>
            runDebuggingAgent({
              provider: deps.provider,
              language: state.language,
              code: state.code,
              ast: state.ast,
              executionResult: state.executionResult,
              executionTrace: state.executionTrace,
            })
          ).then(({ result, metric }) => ({
            debug: result,
            agentMetrics: [metric],
          }))
        );
      }

      if (tasks.has('optimize')) {
        parallelJobs.push(
          withRetries('OptimizationAgent', () =>
            runOptimizerAgent({
              provider: deps.provider,
              language: state.language,
              code: state.code,
              stdin: state.stdin,
              ast: state.ast,
              executeInSandbox: deps.executeInSandbox,
            })
          ).then(({ result, metric }) => ({
            optimization: result,
            agentMetrics: [metric],
          }))
        );
      }

      const settled = await Promise.all(parallelJobs);
      const merged: Partial<CodeDrishtiGraphState> = {
        agentMetrics: [],
      };
      for (const item of settled) {
        if (item.explanation) merged.explanation = item.explanation;
        if (item.complexity) merged.complexity = item.complexity;
        if (item.debug) merged.debug = item.debug;
        if (item.optimization) merged.optimization = item.optimization;
        if (item.agentMetrics) merged.agentMetrics!.push(...item.agentMetrics);
      }
      return merged;
    })
    .addNode('validate', async (state) => {
      const start = Date.now();
      const audit = runValidationAgent({
        ast: state.ast,
        explanation: state.explanation,
        complexity: state.complexity,
        optimization: state.optimization,
        debug: state.debug,
      });
      return {
        explanation: audit.explanation,
        complexity: audit.complexity,
        optimization: audit.optimization,
        debug: audit.debug,
        validationWarnings: audit.warnings,
        agentMetrics: [
          {
            agentName: 'ValidationAgent',
            status: 'COMPLETED',
            durationMs: Date.now() - start,
            tokensUsed: 0,
            retries: 0,
          },
        ],
      };
    })
    .addEdge(START, 'orchestrator')
    .addEdge('orchestrator', 'understand')
    .addConditionalEdges('understand', (state) => {
      const hasSpecialist = state.requestedTasks.some((t) =>
        ['explain', 'complexity', 'debug', 'optimize'].includes(t)
      );
      return hasSpecialist ? 'specialists' : 'validate';
    })
    .addEdge('specialists', 'validate')
    .addEdge('validate', END);

  return graph.compile();
}

export async function executeMultiAgentPipeline(params: {
  provider: LLMProvider;
  language: SupportedLanguage;
  code: string;
  stdin?: string;
  level: ExplanationLevel;
  languageMode: LanguageMode;
  requestedTasks: AgentTask[];
  selectedLine?: number;
  selectedSnippet?: string;
  ast: ASTSummary;
  deterministicComplexity: DeterministicComplexityAnalysis;
  qualityScore?: CodeQualityScore;
  executionResult?: ExecutionResult;
  executionTrace?: ExecutionTrace;
  executeInSandbox?: SandboxExecuteFn;
}): Promise<MultiAgentAnalysisResult> {
  const start = Date.now();
  const compiled = buildCodeDrishtiGraph({
    provider: params.provider,
    executeInSandbox: params.executeInSandbox,
  });

  const finalState = await compiled.invoke({
    language: params.language,
    code: params.code,
    stdin: params.stdin ?? '',
    level: params.level,
    languageMode: params.languageMode,
    requestedTasks: params.requestedTasks,
    selectedLine: params.selectedLine,
    selectedSnippet: params.selectedSnippet,
    ast: params.ast,
    deterministicComplexity: params.deterministicComplexity,
    qualityScore: params.qualityScore,
    executionResult: params.executionResult,
    executionTrace: params.executionTrace,
  });

  const totalTokens = finalState.agentMetrics.reduce((acc, m) => acc + m.tokensUsed, 0);

  return {
    understanding: finalState.understanding ?? {
      purpose: 'Analyzed source code.',
      inputsOutputs: '',
      keySteps: [],
    },
    explanation: finalState.explanation,
    complexity: finalState.complexity,
    optimization: finalState.optimization,
    debug: finalState.debug,
    qualityScore: params.qualityScore,
    agentMetrics: finalState.agentMetrics,
    totalTokens,
    totalDurationMs: Date.now() - start,
    validationWarnings: finalState.validationWarnings,
  };
}
