import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@codedrishti/database';
import { ExplanationLevelSchema, LanguageModeSchema } from '@codedrishti/shared';
import { requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/errors.js';
import { fromPrismaLang } from '../utils/langMapper.js';

export const usersRouter = Router();
usersRouter.use(requireAuth);

const UpdateProfileSchema = z.object({
  name: z.string().min(2).max(80).trim().optional(),
  preferredLevel: ExplanationLevelSchema.optional(),
  preferredLangMode: LanguageModeSchema.optional(),
});

usersRouter.get(
  '/me',
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        preferredLevel: true,
        preferredLangMode: true,
        githubUsername: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    return sendSuccess(res, { user });
  })
);

usersRouter.patch(
  '/me',
  asyncHandler(async (req, res) => {
    const body = UpdateProfileSchema.parse(req.body);
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.preferredLevel !== undefined ? { preferredLevel: body.preferredLevel } : {}),
        ...(body.preferredLangMode !== undefined ? { preferredLangMode: body.preferredLangMode } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        preferredLevel: true,
        preferredLangMode: true,
        githubUsername: true,
        updatedAt: true,
      },
    });
    return sendSuccess(res, { user });
  })
);

usersRouter.get(
  '/me/stats',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const [
      totalAnalyses,
      totalExecutions,
      totalOptimizations,
      totalProjects,
      totalConversations,
      recentProjects,
      recentAnalyses,
      recentConversations,
      languageStats,
      usageAgg,
    ] = await Promise.all([
      prisma.analysis.count({ where: { userId } }),
      prisma.execution.count({ where: { userId } }),
      prisma.optimization.count({ where: { userId } }),
      prisma.project.count({ where: { userId } }),
      prisma.conversation.count({ where: { userId } }),
      prisma.project.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 5,
        include: { _count: { select: { files: true } } },
      }),
      prisma.analysis.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: {
          submission: { select: { id: true, language: true, createdAt: true } },
        },
      }),
      prisma.conversation.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 5,
        include: { _count: { select: { messages: true } } },
      }),
      prisma.codeSubmission.groupBy({
        by: ['language'],
        where: { userId },
        _count: { _all: true },
      }),
      prisma.usageRecord.aggregate({
        where: { userId },
        _sum: { tokensUsed: true, executionMs: true },
      }),
    ]);

    return sendSuccess(res, {
      totals: {
        analyses: totalAnalyses,
        executions: totalExecutions,
        optimizations: totalOptimizations,
        projects: totalProjects,
        conversations: totalConversations,
        tokensUsed: usageAgg._sum.tokensUsed ?? 0,
        executionMs: usageAgg._sum.executionMs ?? 0,
      },
      languageUsage: languageStats.map((g) => ({
        language: fromPrismaLang(g.language),
        count: g._count._all,
      })),
      recentProjects: recentProjects.map((p) => ({
        ...p,
        language: fromPrismaLang(p.language),
      })),
      recentAnalyses: recentAnalyses.map((a) => ({
        id: a.id,
        submissionId: a.submissionId,
        summary: a.summary,
        level: a.level,
        languageMode: a.languageMode,
        language: fromPrismaLang(a.submission.language),
        createdAt: a.createdAt,
      })),
      recentConversations,
    });
  })
);
