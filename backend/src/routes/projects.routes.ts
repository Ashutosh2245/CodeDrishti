import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@codedrishti/database';
import { STARTER_TEMPLATES, SupportedLanguageSchema } from '@codedrishti/shared';
import { requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/errors.js';
import { fromPrismaLang, toPrismaLang } from '../utils/langMapper.js';

export const projectsRouter = Router();
projectsRouter.use(requireAuth);

const FileInputSchema = z.object({
  name: z.string().min(1).max(120),
  path: z.string().min(1).max(255),
  language: SupportedLanguageSchema,
  content: z.string().max(150_000),
  isEntrypoint: z.boolean().optional().default(false),
});

const CreateProjectSchema = z.object({
  title: z.string().min(1).max(120).trim(),
  description: z.string().max(500).optional(),
  language: SupportedLanguageSchema,
  files: z.array(FileInputSchema).min(1).max(20).optional(),
});

const UpdateProjectSchema = z.object({
  title: z.string().min(1).max(120).trim().optional(),
  description: z.string().max(500).optional(),
  language: SupportedLanguageSchema.optional(),
  files: z.array(FileInputSchema).max(20).optional(),
});

projectsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where = {
      userId: req.user!.id,
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: 'insensitive' as const } },
              { description: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.project.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          files: {
            select: { id: true, name: true, path: true, language: true, isEntrypoint: true },
          },
        },
      }),
      prisma.project.count({ where }),
    ]);

    return sendSuccess(res, {
      items: items.map((p) => ({
        ...p,
        language: fromPrismaLang(p.language),
        files: p.files.map((f) => ({ ...f, language: fromPrismaLang(f.language) })),
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

projectsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = CreateProjectSchema.parse(req.body);
    const starter = STARTER_TEMPLATES[body.language];
    const filesToCreate = body.files ?? [
      {
        name: starter.filename,
        path: starter.filename,
        language: body.language,
        content: starter.code,
        isEntrypoint: true,
      },
    ];

    const project = await prisma.project.create({
      data: {
        userId: req.user!.id,
        title: body.title,
        description: body.description,
        language: toPrismaLang(body.language),
        files: {
          create: filesToCreate.map((f) => ({
            name: f.name,
            path: f.path,
            language: toPrismaLang(f.language),
            content: f.content,
            isEntrypoint: f.isEntrypoint,
          })),
        },
      },
      include: { files: true },
    });

    return sendSuccess(
      res,
      {
        project: {
          ...project,
          language: fromPrismaLang(project.language),
          files: project.files.map((f) => ({ ...f, language: fromPrismaLang(f.language) })),
        },
      },
      201
    );
  })
);

projectsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const project = await prisma.project.findFirst({
      where: { id, userId: req.user!.id },
      include: { files: { orderBy: { createdAt: 'asc' } } },
    });
    if (!project) throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found');

    return sendSuccess(res, {
      project: {
        ...project,
        language: fromPrismaLang(project.language),
        files: project.files.map((f) => ({ ...f, language: fromPrismaLang(f.language) })),
      },
    });
  })
);

projectsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const body = UpdateProjectSchema.parse(req.body);
    const existing = await prisma.project.findFirst({
      where: { id, userId: req.user!.id },
    });
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found');

    const updated = await prisma.$transaction(async (tx) => {
      if (body.files) {
        await tx.codeFile.deleteMany({ where: { projectId: existing.id } });
        await tx.codeFile.createMany({
          data: body.files.map((f) => ({
            projectId: existing.id,
            name: f.name,
            path: f.path,
            language: toPrismaLang(f.language),
            content: f.content,
            isEntrypoint: f.isEntrypoint,
          })),
        });
      }

      return tx.project.update({
        where: { id: existing.id },
        data: {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(body.language !== undefined ? { language: toPrismaLang(body.language) } : {}),
        },
        include: { files: { orderBy: { createdAt: 'asc' } } },
      });
    });

    return sendSuccess(res, {
      project: {
        ...updated,
        language: fromPrismaLang(updated.language),
        files: updated.files.map((f) => ({ ...f, language: fromPrismaLang(f.language) })),
      },
    });
  })
);

projectsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.project.findFirst({
      where: { id, userId: req.user!.id },
    });
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found');

    await prisma.project.delete({ where: { id: existing.id } });
    return sendSuccess(res, { deleted: true });
  })
);
