import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@codedrishti/database';
import {
  AnalyzeRequestSchema,
  ChatMessageRequestSchema,
  ExplanationLevelSchema,
  LanguageModeSchema,
  SupportedLanguageSchema,
} from '@codedrishti/shared';
import { analyzeDeterministicComplexity, parseAndAnalyzeAST } from '@codedrishti/code-engine';
import {
  executeMultiAgentPipeline,
  generateInterviewQuestions,
  getLLMProvider,
  runDSALearningBreakdown,
  streamTutorReply,
} from '@codedrishti/ai-engine';
import { executeCodeInSandbox } from '@codedrishti/execution-service';
import { requireAuth } from '../middleware/auth.js';
import { aiRateLimiter } from '../middleware/rateLimit.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/errors.js';
import { toPrismaLang } from '../utils/langMapper.js';

export const aiRouter = Router();
aiRouter.use(requireAuth);

// Streaming SSE AI Coding Tutor
aiRouter.post(
  '/chat',
  aiRateLimiter,
  asyncHandler(async (req, res) => {
    const body = ChatMessageRequestSchema.parse(req.body);
    const provider = getLLMProvider();
    const ast = await parseAndAnalyzeAST(body.code, body.language);

    let conversation = body.conversationId
      ? await prisma.conversation.findFirst({
          where: { id: body.conversationId, userId: req.user!.id },
          include: { messages: { orderBy: { createdAt: 'asc' }, take: 20 } },
        })
      : null;

    if (body.conversationId && !conversation) {
      throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
    }

    if (!conversation) {
      conversation = await prisma.conversation.create({
        data: {
          userId: req.user!.id,
          projectId: body.projectId,
          title: body.message.slice(0, 70),
          level: body.level,
          languageMode: body.languageMode,
        },
        include: { messages: true },
      });
    }

    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'USER',
        content: body.message,
        selectedLine: body.selectedLine,
      },
    });

    const history = conversation.messages.map((m) => ({
      role: (m.role === 'ASSISTANT' ? 'assistant' : 'user') as 'user' | 'assistant',
      content: m.content,
    }));

    const wantsStream = req.headers.accept?.includes('text/event-stream');

    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();

      res.write(`data: ${JSON.stringify({ type: 'meta', conversationId: conversation.id })}\n\n`);

      const { fullText, tokensUsed } = await streamTutorReply({
        provider,
        language: body.language,
        code: body.code,
        ast,
        selectedLine: body.selectedLine,
        selectedFunction: body.selectedFunction,
        level: body.level,
        languageMode: body.languageMode,
        history,
        userMessage: body.message,
        onChunk: (delta) => {
          res.write(`data: ${JSON.stringify({ type: 'delta', delta })}\n\n`);
        },
      });

      const assistantMsg = await prisma.message.create({
        data: {
          conversationId: conversation.id,
          role: 'ASSISTANT',
          content: fullText,
          selectedLine: body.selectedLine,
          tokensUsed,
        },
      });

      await prisma.usageRecord.create({
        data: {
          userId: req.user!.id,
          actionType: 'TUTOR_CHAT',
          language: toPrismaLang(body.language),
          tokensUsed,
        },
      });

      res.write(
        `data: ${JSON.stringify({ type: 'done', messageId: assistantMsg.id, tokensUsed })}\n\n`
      );
      res.end();
      return;
    }

    let fullText = '';
    const result = await streamTutorReply({
      provider,
      language: body.language,
      code: body.code,
      ast,
      selectedLine: body.selectedLine,
      selectedFunction: body.selectedFunction,
      level: body.level,
      languageMode: body.languageMode,
      history,
      userMessage: body.message,
      onChunk: (d) => {
        fullText += d;
      },
    });

    const assistantMsg = await prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'ASSISTANT',
        content: result.fullText || fullText,
        selectedLine: body.selectedLine,
        tokensUsed: result.tokensUsed,
      },
    });

    await prisma.usageRecord.create({
      data: {
        userId: req.user!.id,
        actionType: 'TUTOR_CHAT',
        language: toPrismaLang(body.language),
        tokensUsed: result.tokensUsed,
      },
    });

    return sendSuccess(res, {
      conversationId: conversation.id,
      message: assistantMsg,
      tokensUsed: result.tokensUsed,
    });
  })
);

// Direct LangGraph multi-agent invocation
aiRouter.post(
  '/agents/run',
  aiRateLimiter,
  asyncHandler(async (req, res) => {
    const body = AnalyzeRequestSchema.parse(req.body);
    const provider = getLLMProvider();
    const ast = await parseAndAnalyzeAST(body.code, body.language);
    const deterministicComplexity = analyzeDeterministicComplexity(body.code, ast);

    const result = await executeMultiAgentPipeline({
      provider,
      language: body.language,
      code: body.code,
      stdin: body.stdin,
      level: body.level,
      languageMode: body.languageMode,
      requestedTasks: body.tasks ?? ['understand', 'explain', 'complexity'],
      ast,
      deterministicComplexity,
      executeInSandbox: (lang, src, input) => executeCodeInSandbox(lang, src, input),
    });

    await prisma.usageRecord.create({
      data: {
        userId: req.user!.id,
        actionType: 'AGENTS_RUN',
        language: toPrismaLang(body.language),
        tokensUsed: result.totalTokens,
        executionMs: result.totalDurationMs,
      },
    });

    return sendSuccess(res, { ast, result });
  })
);

aiRouter.get(
  '/conversations',
  asyncHandler(async (req, res) => {
    const conversations = await prisma.conversation.findMany({
      where: { userId: req.user!.id },
      orderBy: { updatedAt: 'desc' },
      take: 30,
      include: { _count: { select: { messages: true } } },
    });
    return sendSuccess(res, { items: conversations });
  })
);

aiRouter.get(
  '/conversations/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const conversation = await prisma.conversation.findFirst({
      where: { id, userId: req.user!.id },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    if (!conversation) throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
    return sendSuccess(res, { conversation });
  })
);

aiRouter.delete(
  '/conversations/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const conversation = await prisma.conversation.findFirst({
      where: { id, userId: req.user!.id },
    });
    if (!conversation) throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
    await prisma.conversation.delete({ where: { id: conversation.id } });
    return sendSuccess(res, { deleted: true });
  })
);

const DSARequestSchema = z.object({
  topic: z.string().min(2).max(120),
  language: SupportedLanguageSchema,
  code: z.string().min(1).max(100_000),
  level: ExplanationLevelSchema.default('INTERMEDIATE'),
  languageMode: LanguageModeSchema.default('ENGLISH'),
});

aiRouter.post(
  '/dsa',
  aiRateLimiter,
  asyncHandler(async (req, res) => {
    const body = DSARequestSchema.parse(req.body);
    const provider = getLLMProvider();
    const { result, tokensUsed } = await runDSALearningBreakdown({
      provider,
      topic: body.topic,
      language: body.language,
      code: body.code,
      level: body.level,
      languageMode: body.languageMode,
    });

    await prisma.usageRecord.create({
      data: {
        userId: req.user!.id,
        actionType: 'DSA_LEARNING',
        language: toPrismaLang(body.language),
        tokensUsed,
        metadataJson: { topic: body.topic },
      },
    });

    return sendSuccess(res, { dsa: result, tokensUsed });
  })
);

const InterviewRequestSchema = z.object({
  language: SupportedLanguageSchema,
  code: z.string().min(1).max(100_000),
  level: ExplanationLevelSchema.default('INTERMEDIATE'),
});

aiRouter.post(
  '/interview',
  aiRateLimiter,
  asyncHandler(async (req, res) => {
    const body = InterviewRequestSchema.parse(req.body);
    const provider = getLLMProvider();
    const { result, tokensUsed } = await generateInterviewQuestions({
      provider,
      language: body.language,
      code: body.code,
      level: body.level,
    });

    await prisma.usageRecord.create({
      data: {
        userId: req.user!.id,
        actionType: 'INTERVIEW_PREP',
        language: toPrismaLang(body.language),
        tokensUsed,
      },
    });

    return sendSuccess(res, { questions: result, tokensUsed });
  })
);
