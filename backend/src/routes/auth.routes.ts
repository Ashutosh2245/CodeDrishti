import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@codedrishti/database';
import { env } from '../config/env.js';
import { authRateLimiter } from '../middleware/rateLimit.js';
import {
  generateOpaqueToken,
  hashPassword,
  sha256,
  signAccessToken,
  verifyPassword,
} from '../utils/crypto.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/errors.js';

export const authRouter = Router();

const REFRESH_COOKIE_NAME = 'cm_refresh_token';

const SignupSchema = z.object({
  name: z.string().min(2).max(80).trim(),
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(8).max(128),
});

const LoginSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(1).max(128),
});

const ForgotPasswordSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
});

const ResetPasswordSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8).max(128),
});

function setRefreshCookie(res: Parameters<typeof authRouter.post>[1] extends (...args: infer A) => unknown ? A[1] : never, rawToken: string) {
  res.cookie(REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: env.jwtRefreshExpiresDays * 24 * 60 * 60 * 1000,
  });
}

async function issueSessionTokens(
  user: { id: string; email: string; name: string },
  familyId?: string,
  meta?: { ip?: string; userAgent?: string }
) {
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    name: user.name,
  });
  const rawRefresh = generateOpaqueToken(48);
  const tokenHash = sha256(rawRefresh);
  const expiresAt = new Date(Date.now() + env.jwtRefreshExpiresDays * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      familyId: familyId ?? crypto.randomUUID(),
      expiresAt,
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
    },
  });

  return { accessToken, rawRefresh };
}

authRouter.post(
  '/signup',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const body = SignupSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const passwordHash = await hashPassword(body.password);
    const user = await prisma.user.create({
      data: {
        name: body.name,
        email: body.email,
        passwordHash,
      },
      select: {
        id: true,
        name: true,
        email: true,
        preferredLevel: true,
        preferredLangMode: true,
        createdAt: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        event: 'AUTH_SIGNUP',
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    });

    const { accessToken, rawRefresh } = await issueSessionTokens(user, undefined, {
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });

    setRefreshCookie(res, rawRefresh);
    return sendSuccess(res, { user, accessToken }, 201);
  })
);

authRouter.post(
  '/login',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const body = LoginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email } });
    if (!user || !(await verifyPassword(user.passwordHash, body.password))) {
      await prisma.auditLog.create({
        data: {
          userId: user?.id,
          event: 'AUTH_LOGIN_FAILED',
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
          detailsJson: { email: body.email },
        },
      });
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const { accessToken, rawRefresh } = await issueSessionTokens(user, undefined, {
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        event: 'AUTH_LOGIN',
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    });

    setRefreshCookie(res, rawRefresh);
    return sendSuccess(res, {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        preferredLevel: user.preferredLevel,
        preferredLangMode: user.preferredLangMode,
        createdAt: user.createdAt,
      },
      accessToken,
    });
  })
);

authRouter.post(
  '/refresh',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
    if (!rawRefresh || typeof rawRefresh !== 'string') {
      throw new AppError(401, 'NO_REFRESH_TOKEN', 'Refresh token is missing');
    }

    const tokenHash = sha256(rawRefresh);
    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid');
    }

    // Reuse detection: if token was already revoked, revoke the entire family!
    if (stored.revokedAt) {
      await prisma.refreshToken.updateMany({
        where: { familyId: stored.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await prisma.auditLog.create({
        data: {
          userId: stored.userId,
          event: 'AUTH_REFRESH_REUSE_DETECTED',
          ipAddress: req.ip,
          detailsJson: { familyId: stored.familyId },
        },
      });
      res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
      throw new AppError(401, 'TOKEN_REUSE_DETECTED', 'Session compromised; please log in again');
    }

    if (stored.expiresAt < new Date()) {
      throw new AppError(401, 'REFRESH_EXPIRED', 'Refresh token has expired');
    }

    // Rotate: revoke current token and issue new one in same family
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const { accessToken, rawRefresh: nextRefresh } = await issueSessionTokens(
      stored.user,
      stored.familyId,
      { ip: req.ip, userAgent: req.get('user-agent') }
    );

    setRefreshCookie(res, nextRefresh);
    return sendSuccess(res, {
      accessToken,
      user: {
        id: stored.user.id,
        name: stored.user.name,
        email: stored.user.email,
        preferredLevel: stored.user.preferredLevel,
        preferredLangMode: stored.user.preferredLangMode,
      },
    });
  })
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
    if (rawRefresh && typeof rawRefresh === 'string') {
      const tokenHash = sha256(rawRefresh);
      const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });
      if (stored) {
        await prisma.refreshToken.updateMany({
          where: { familyId: stored.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    }
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
    return sendSuccess(res, { loggedOut: true });
  })
);

authRouter.post(
  '/forgot-password',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const body = ForgotPasswordSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email } });
    let devResetToken: string | undefined;

    if (user) {
      const rawToken = generateOpaqueToken(32);
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(rawToken),
          expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      });
      if (env.nodeEnv !== 'production') {
        devResetToken = rawToken;
      }
    }

    return sendSuccess(res, {
      message: 'If an account matches that email, password reset instructions have been generated.',
      ...(devResetToken ? { devResetToken } : {}),
    });
  })
);

authRouter.post(
  '/reset-password',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const body = ResetPasswordSchema.parse(req.body);
    const tokenHash = sha256(body.token);
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new AppError(400, 'INVALID_RESET_TOKEN', 'Password reset token is invalid or expired');
    }

    const newHash = await hashPassword(body.newPassword);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash: newHash },
      }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      prisma.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return sendSuccess(res, { reset: true });
  })
);
