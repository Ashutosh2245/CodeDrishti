import { Router } from 'express';
import { z } from 'zod';
import { prisma, type Prisma } from '@codedrishti/database';
import {
  AnalyzeRequestSchema,
  CodeInputSchema,
  ExplainRequestSchema,
  type ExecutionResult,
  type ExecutionTrace,
} from '@codedrishti/shared';
import {
  analyzeCodeQuality,
  analyzeDeterministicComplexity,
  parseAndAnalyzeAST,
} from '@codedrishti/code-engine';
import {
  executeMultiAgentPipeline,
  getLLMProvider,
  runComplexityAgent,
  runDebuggingAgent,
  runExplanationAgent,
  runOptimizerAgent,
} from '@codedrishti/ai-engine';
import { enqueueExecutionJob, executeCodeInSandbox } from '@codedrishti/execution-service';
import { requireAuth } from '../middleware/auth.js';
import { aiRateLimiter, executionRateLimiter } from '../middleware/rateLimit.js';
import { sha256 } from '../utils/crypto.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/errors.js';
import { toPrismaLang } from '../utils/langMapper.js';

export const codeRouter = Router();
codeRouter.use(requireAuth);

async function recordSubmission(params: {
  userId: string;
  projectId?: string;
  language: 'java' | 'python' | 'cpp' | 'javascript';
  code: string;
  stdin: string;
  astJson: unknown;
}) {
  if (params.projectId) {
    const owned = await prisma.project.findFirst({
      where: { id: params.projectId, userId: params.userId },
      select: { id: true },
    });
    if (!owned) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to the specified project');
    }
  }

  return prisma.codeSubmission.create({
    data: {
      userId: params.userId,
      projectId: params.projectId,
      language: toPrismaLang(params.language),
      codeHash: sha256(params.code),
      sourceCode: params.code,
      stdin: params.stdin,
      astJson: params.astJson as Prisma.InputJsonValue,
    },
  });
}

// Deterministic Tree-sitter parse + AST + quality score
codeRouter.post(
  '/parse',
  asyncHandler(async (req, res) => {
    const body = CodeInputSchema.parse(req.body);
    const ast = await parseAndAnalyzeAST(body.code, body.language);
    const deterministicComplexity = analyzeDeterministicComplexity(body.code, ast);
    const qualityScore = analyzeCodeQuality(body.code, ast);
    return sendSuccess(res, { ast, deterministicComplexity, qualityScore });
  })
);

// Isolated compilation & execution
codeRouter.post(
  '/execute',
  executionRateLimiter,
  asyncHandler(async (req, res) => {
    const body = CodeInputSchema.parse(req.body);
    const ast = await parseAndAnalyzeAST(body.code, body.language);
    const submission = await recordSubmission({
      userId: req.user!.id,
      projectId: body.projectId,
      language: body.language,
      code: body.code,
      stdin: body.stdin,
      astJson: ast,
    });

    const result = (await enqueueExecutionJob({
      kind: 'execute',
      language: body.language,
      code: body.code,
      stdin: body.stdin,
    })) as ExecutionResult;

    const execution = await prisma.execution.create({
      data: {
        submissionId: submission.id,
        userId: req.user!.id,
        status: result.status,
        stdout: result.stdout,
        stderr: result.stderr,
        compileOutput: result.compileOutput,
        exitCode: result.exitCode,
        durationMs: result.durationMs,
        memoryKb: result.memoryKb,
        timedOut: result.timedOut,
      },
    });

    await prisma.usageRecord.create({
      data: {
        userId: req.user!.id,
        actionType: 'EXECUTE',
        language: toPrismaLang(body.language),
        executionMs: result.durationMs,
      },
    });

    return sendSuccess(res, { submissionId: submission.id, executionId: execution.id, result });
  })
);

// Real execution-based dry-run trace
codeRouter.post(
  '/dry-run',
  executionRateLimiter,
  asyncHandler(async (req, res) => {
    const body = CodeInputSchema.parse(req.body);
    const ast = await parseAndAnalyzeAST(body.code, body.language);
    const submission = await recordSubmission({
      userId: req.user!.id,
      projectId: body.projectId,
      language: body.language,
      code: body.code,
      stdin: body.stdin,
      astJson: ast,
    });

    const trace = (await enqueueExecutionJob({
      kind: 'dry-run',
      language: body.language,
      code: body.code,
      stdin: body.stdin,
    })) as ExecutionTrace;

    const traceHash = sha256(JSON.stringify({ steps: trace.steps, language: trace.language }));
    const execRow = await prisma.execution.create({
      data: {
        submissionId: submission.id,
        userId: req.user!.id,
        status: trace.executionResult.status,
        stdout: trace.executionResult.stdout,
        stderr: trace.executionResult.stderr,
        compileOutput: trace.executionResult.compileOutput,
        exitCode: trace.executionResult.exitCode,
        durationMs: trace.executionResult.durationMs,
        memoryKb: trace.executionResult.memoryKb,
        timedOut: trace.executionResult.timedOut,
      },
    });

    // Avoid storing duplicate identical trace payloads if same traceHash already exists for this user
    const existingTrace = await prisma.executionTrace.findFirst({
      where: { traceHash, execution: { userId: req.user!.id } },
      select: { id: true },
    });

    if (!existingTrace) {
      await prisma.executionTrace.create({
        data: {
          executionId: execRow.id,
          traceHash,
          stepCount: trace.totalSteps,
          stepsJson: trace.steps as unknown as Prisma.InputJsonValue,
          recursionJson: trace.recursionTree as unknown as Prisma.InputJsonValue,
          truncated: trace.truncated,
          tracerBackend: trace.tracerBackend,
        },
      });
    }

    await prisma.usageRecord.create({
      data: {
        userId: req.user!.id,
        actionType: 'DRY_RUN',
        language: toPrismaLang(body.language),
        executionMs: trace.executionResult.durationMs,
      },
    });

    return sendSuccess(res, { submissionId: submission.id, executionId: execRow.id, trace });
  })
);

// Line-by-line & selective explanation
codeRouter.post(
  '/explain',
  aiRateLimiter,
  asyncHandler(async (req, res) => {
    const body = ExplainRequestSchema.parse(req.body);
    const provider = getLLMProvider();
    const ast = await parseAndAnalyzeAST(body.code, body.language);
    const qualityScore = analyzeCodeQuality(body.code, ast);

    const submission = await recordSubmission({
      userId: req.user!.id,
      projectId: body.projectId,
      language: body.language,
      code: body.code,
      stdin: body.stdin,
      astJson: ast,
    });

    const { result, tokensUsed } = await runExplanationAgent({
      provider,
      language: body.language,
      code: body.code,
      ast,
      level: body.level,
      languageMode: body.languageMode,
      selectedLine: body.selectedLine,
      selectedSnippet: body.selectedSnippet,
    });

    const analysis = await prisma.analysis.create({
      data: {
        submissionId: submission.id,
        userId: req.user!.id,
        level: body.level,
        languageMode: body.languageMode,
        summary: result.overview,
        lineExplanationsJson: result as unknown as Prisma.InputJsonValue,
        qualityScoreJson: qualityScore as unknown as Prisma.InputJsonValue,
        tokensUsed,
      },
    });

    await prisma.usageRecord.create({
      data: {
        userId: req.user!.id,
        actionType: 'EXPLAIN',
        language: toPrismaLang(body.language),
        tokensUsed,
      },
    });

    return sendSuccess(res, {
      submissionId: submission.id,
      analysisId: analysis.id,
      ast,
      qualityScore,
      explanation: result,
      tokensUsed,
    });
  })
);

// Hybrid complexity analysis
codeRouter.post(
  '/complexity',
  aiRateLimiter,
  asyncHandler(async (req, res) => {
    const body = CodeInputSchema.parse(req.body);
    const provider = getLLMProvider();
    const ast = await parseAndAnalyzeAST(body.code, body.language);
    const deterministic = analyzeDeterministicComplexity(body.code, ast);

    const submission = await recordSubmission({
      userId: req.user!.id,
      projectId: body.projectId,
      language: body.language,
      code: body.code,
      stdin: body.stdin,
      astJson: ast,
    });

    const { result, tokensUsed } = await runComplexityAgent({
      provider,
      language: body.language,
      code: body.code,
      ast,
      deterministic,
    });

    await prisma.analysis.create({
      data: {
        submissionId: submission.id,
        userId: req.user!.id,
        summary: `Time: ${result.timeComplexity.worst}, Space: ${result.spaceComplexity.auxiliary}`,
        lineExplanationsJson: [],
        complexityJson: result as unknown as Prisma.InputJsonValue,
        tokensUsed,
      },
    });

    await prisma.usageRecord.create({
      data: {
        userId: req.user!.id,
        actionType: 'COMPLEXITY',
        language: toPrismaLang(body.language),
        tokensUsed,
      },
    });

    return sendSuccess(res, { submissionId: submission.id, complexity: result, tokensUsed });
  })
);

// AI Code Optimization + Sandbox Equivalence Verification
codeRouter.post(
  '/optimize',
  aiRateLimiter,
  asyncHandler(async (req, res) => {
    const body = CodeInputSchema.parse(req.body);
    const provider = getLLMProvider();
    const ast = await parseAndAnalyzeAST(body.code, body.language);

    const submission = await recordSubmission({
      userId: req.user!.id,
      projectId: body.projectId,
      language: body.language,
      code: body.code,
      stdin: body.stdin,
      astJson: ast,
    });

    const { result, tokensUsed } = await runOptimizerAgent({
      provider,
      language: body.language,
      code: body.code,
      stdin: body.stdin,
      ast,
      executeInSandbox: (lang, src, input) => executeCodeInSandbox(lang, src, input),
    });

    const optRow = await prisma.optimization.create({
      data: {
        submissionId: submission.id,
        userId: req.user!.id,
        originalComplexity: result.originalComplexity,
        optimizedComplexity: result.optimizedComplexity,
        originalSpace: result.originalSpace,
        optimizedSpace: result.optimizedSpace,
        optimizedCode: result.optimizedCode,
        explanation: result.explanation,
        tradeoffsJson: result.tradeoffs as unknown as Prisma.InputJsonValue,
        validationStatus: result.validationStatus,
        testResultsJson: result.testResults as unknown as Prisma.InputJsonValue,
      },
    });

    await prisma.usageRecord.create({
      data: {
        userId: req.user!.id,
        actionType: 'OPTIMIZE',
        language: toPrismaLang(body.language),
        tokensUsed,
      },
    });

    return sendSuccess(res, {
      submissionId: submission.id,
      optimizationId: optRow.id,
      optimization: result,
      tokensUsed,
    });
  })
);

// Debugging Agent + diagnostics
codeRouter.post(
  '/debug',
  aiRateLimiter,
  asyncHandler(async (req, res) => {
    const body = CodeInputSchema.parse(req.body);
    const provider = getLLMProvider();
    const ast = await parseAndAnalyzeAST(body.code, body.language);

    const submission = await recordSubmission({
      userId: req.user!.id,
      projectId: body.projectId,
      language: body.language,
      code: body.code,
      stdin: body.stdin,
      astJson: ast,
    });

    // Run in sandbox so confirmed compiler/runtime diagnostics are captured
    const executionResult = await executeCodeInSandbox(body.language, body.code, body.stdin);

    const { result, tokensUsed } = await runDebuggingAgent({
      provider,
      language: body.language,
      code: body.code,
      ast,
      executionResult,
    });

    const dbgRow = await prisma.debugReport.create({
      data: {
        submissionId: submission.id,
        userId: req.user!.id,
        summary: result.summary,
        issuesJson: result.issues as unknown as Prisma.InputJsonValue,
        correctedCode: result.correctedCode,
        edgeCasesJson: result.edgeCasesToTest as unknown as Prisma.InputJsonValue,
      },
    });

    await prisma.usageRecord.create({
      data: {
        userId: req.user!.id,
        actionType: 'DEBUG',
        language: toPrismaLang(body.language),
        tokensUsed,
      },
    });

    return sendSuccess(res, {
      submissionId: submission.id,
      debugReportId: dbgRow.id,
      executionResult,
      debug: result,
      tokensUsed,
    });
  })
);

// Full multi-agent orchestration pipeline
codeRouter.post(
  '/analyze',
  aiRateLimiter,
  asyncHandler(async (req, res) => {
    const body = AnalyzeRequestSchema.parse(req.body);
    const provider = getLLMProvider();
    const ast = await parseAndAnalyzeAST(body.code, body.language);
    const deterministicComplexity = analyzeDeterministicComplexity(body.code, ast);
    const qualityScore = analyzeCodeQuality(body.code, ast);

    const submission = await recordSubmission({
      userId: req.user!.id,
      projectId: body.projectId,
      language: body.language,
      code: body.code,
      stdin: body.stdin,
      astJson: ast,
    });

    let executionResult: ExecutionResult | undefined;
    let executionTrace: ExecutionTrace | undefined;

    if (body.includeDryRun) {
      try {
        executionTrace = (await enqueueExecutionJob({
          kind: 'dry-run',
          language: body.language,
          code: body.code,
          stdin: body.stdin,
        })) as ExecutionTrace;
        executionResult = executionTrace.executionResult;
      } catch (err) {
        executionResult = {
          success: false,
          status: 'INTERNAL_ERROR',
          stdout: '',
          stderr: err instanceof Error ? err.message : 'Dry run tracer failed',
          compileOutput: '',
          exitCode: null,
          durationMs: 0,
          memoryKb: 0,
          timedOut: false,
          truncated: false,
          sandboxMode: 'local-restricted',
        };
      }
    } else if (body.includeExecution) {
      executionResult = (await enqueueExecutionJob({
        kind: 'execute',
        language: body.language,
        code: body.code,
        stdin: body.stdin,
      })) as ExecutionResult;
    }

    const tasks = body.tasks ?? ['understand', 'explain', 'complexity', 'debug'];

    const pipelineResult = await executeMultiAgentPipeline({
      provider,
      language: body.language,
      code: body.code,
      stdin: body.stdin,
      level: body.level,
      languageMode: body.languageMode,
      requestedTasks: tasks,
      ast,
      deterministicComplexity,
      qualityScore,
      executionResult,
      executionTrace,
      executeInSandbox: (lang, src, input) => executeCodeInSandbox(lang, src, input),
    });

    const analysis = await prisma.analysis.create({
      data: {
        submissionId: submission.id,
        userId: req.user!.id,
        level: body.level,
        languageMode: body.languageMode,
        summary: pipelineResult.understanding.purpose,
        lineExplanationsJson: (pipelineResult.explanation ?? {}) as unknown as Prisma.InputJsonValue,
        complexityJson: (pipelineResult.complexity ?? {}) as unknown as Prisma.InputJsonValue,
        qualityScoreJson: qualityScore as unknown as Prisma.InputJsonValue,
        agentMetricsJson: pipelineResult.agentMetrics as unknown as Prisma.InputJsonValue,
        tokensUsed: pipelineResult.totalTokens,
      },
    });

    if (pipelineResult.optimization) {
      await prisma.optimization.create({
        data: {
          submissionId: submission.id,
          userId: req.user!.id,
          originalComplexity: pipelineResult.optimization.originalComplexity,
          optimizedComplexity: pipelineResult.optimization.optimizedComplexity,
          originalSpace: pipelineResult.optimization.originalSpace,
          optimizedSpace: pipelineResult.optimization.optimizedSpace,
          optimizedCode: pipelineResult.optimization.optimizedCode,
          explanation: pipelineResult.optimization.explanation,
          tradeoffsJson: pipelineResult.optimization.tradeoffs as unknown as Prisma.InputJsonValue,
          validationStatus: pipelineResult.optimization.validationStatus,
          testResultsJson: pipelineResult.optimization.testResults as unknown as Prisma.InputJsonValue,
        },
      });
    }

    if (pipelineResult.debug) {
      await prisma.debugReport.create({
        data: {
          submissionId: submission.id,
          userId: req.user!.id,
          summary: pipelineResult.debug.summary,
          issuesJson: pipelineResult.debug.issues as unknown as Prisma.InputJsonValue,
          correctedCode: pipelineResult.debug.correctedCode,
          edgeCasesJson: pipelineResult.debug.edgeCasesToTest as unknown as Prisma.InputJsonValue,
        },
      });
    }

    await prisma.usageRecord.create({
      data: {
        userId: req.user!.id,
        actionType: 'ANALYZE_MULTI_AGENT',
        language: toPrismaLang(body.language),
        tokensUsed: pipelineResult.totalTokens,
        executionMs: pipelineResult.totalDurationMs,
      },
    });

    return sendSuccess(res, {
      submissionId: submission.id,
      analysisId: analysis.id,
      ast,
      executionResult,
      executionTrace,
      analysis: pipelineResult,
    });
  })
);

// Side-by-side Optimization Playground execution
const CompareSchema = z.object({
  language: z.enum(['java', 'python', 'cpp', 'javascript']),
  originalCode: z.string().min(1).max(100_000),
  optimizedCode: z.string().min(1).max(100_000),
  stdin: z.string().max(32_000).default(''),
});

codeRouter.post(
  '/compare',
  executionRateLimiter,
  asyncHandler(async (req, res) => {
    const body = CompareSchema.parse(req.body);
    const [original, optimized] = await Promise.all([
      executeCodeInSandbox(body.language, body.originalCode, body.stdin),
      executeCodeInSandbox(body.language, body.optimizedCode, body.stdin),
    ]);
    return sendSuccess(res, {
      original,
      optimized,
      outputMatched:
        original.success && optimized.success && original.stdout.trim() === optimized.stdout.trim(),
    });
  })
);
