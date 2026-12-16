import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { prisma } from '@codedrishti/database';
import { SupportedLanguageSchema } from '@codedrishti/shared';
import { requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/errors.js';
import { fromPrismaLang, toPrismaLang } from '../utils/langMapper.js';

export const historyRouter = Router();
historyRouter.use(requireAuth);

historyRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const langParam =
      typeof req.query.language === 'string' && req.query.language !== 'all'
        ? SupportedLanguageSchema.safeParse(req.query.language)
        : null;

    const where = {
      userId: req.user!.id,
      ...(langParam?.success ? { language: toPrismaLang(langParam.data) } : {}),
      ...(search
        ? {
            OR: [
              { sourceCode: { contains: search, mode: 'insensitive' as const } },
              {
                analyses: {
                  some: { summary: { contains: search, mode: 'insensitive' as const } },
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.codeSubmission.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          analyses: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, summary: true, level: true, languageMode: true, complexityJson: true },
          },
          executions: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, status: true, durationMs: true },
          },
          optimizations: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, validationStatus: true, optimizedComplexity: true },
          },
          debugReports: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, summary: true },
          },
        },
      }),
      prisma.codeSubmission.count({ where }),
    ]);

    return sendSuccess(res, {
      items: items.map((s) => ({
        ...s,
        language: fromPrismaLang(s.language),
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

historyRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const submission = await prisma.codeSubmission.findFirst({
      where: { id, userId: req.user!.id },
      include: {
        analyses: { orderBy: { createdAt: 'desc' } },
        executions: { orderBy: { createdAt: 'desc' }, include: { trace: true } },
        optimizations: { orderBy: { createdAt: 'desc' } },
        debugReports: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!submission) throw new AppError(404, 'HISTORY_NOT_FOUND', 'History record not found');

    return sendSuccess(res, {
      submission: {
        ...submission,
        language: fromPrismaLang(submission.language),
      },
    });
  })
);

historyRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const submission = await prisma.codeSubmission.findFirst({
      where: { id, userId: req.user!.id },
    });
    if (!submission) throw new AppError(404, 'HISTORY_NOT_FOUND', 'History record not found');
    await prisma.codeSubmission.delete({ where: { id: submission.id } });
    return sendSuccess(res, { deleted: true });
  })
);

historyRouter.get(
  '/:id/export/pdf',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const submission = await prisma.codeSubmission.findFirst({
      where: { id, userId: req.user!.id },
      include: {
        analyses: { orderBy: { createdAt: 'desc' }, take: 1 },
        optimizations: { orderBy: { createdAt: 'desc' }, take: 1 },
        debugReports: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!submission) throw new AppError(404, 'HISTORY_NOT_FOUND', 'History record not found');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="codedrishti-report-${submission.id.slice(0, 8)}.pdf"`);

    const doc = new PDFDocument({ margin: 45 });
    doc.pipe(res);

    doc.fontSize(20).text('CodeDrishti — Analysis Report', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(10).text(`Language: ${fromPrismaLang(submission.language)} | Date: ${submission.createdAt.toISOString()}`);
    doc.moveDown();

    doc.fontSize(14).text('Source Code');
    doc.font('Courier').fontSize(9).text(submission.sourceCode);
    doc.font('Helvetica').moveDown();

    const analysis = submission.analyses[0];
    if (analysis) {
      doc.fontSize(14).text('Explanation Summary');
      doc.fontSize(10).text(analysis.summary);
      doc.moveDown();

      const comp = analysis.complexityJson as Record<string, unknown> | null;
      if (comp && Object.keys(comp).length > 0) {
        doc.fontSize(14).text('Complexity Analysis');
        doc.fontSize(10).text(JSON.stringify(comp, null, 2));
        doc.moveDown();
      }
    }

    const opt = submission.optimizations[0];
    if (opt) {
      doc.fontSize(14).text(`Optimization (${opt.validationStatus})`);
      doc.fontSize(10).text(`Original: ${opt.originalComplexity} -> Optimized: ${opt.optimizedComplexity}`);
      doc.text(opt.explanation);
      doc.moveDown();
    }

    const dbg = submission.debugReports[0];
    if (dbg) {
      doc.fontSize(14).text('Debugging Report');
      doc.fontSize(10).text(dbg.summary);
      doc.moveDown();
    }

    doc.end();
  })
);
