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
const OAUTH_STATE_COOKIE = 'cm_oauth_state';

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
    sameSite: env.cookieSameSite,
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
    if (!user || !user.passwordHash || !(await verifyPassword(user.passwordHash, body.password))) {
      await prisma.auditLog.create({
        data: {
          userId: user?.id,
          event: 'AUTH_LOGIN_FAILED',
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
          detailsJson: { email: body.email },
        },
      });
      if (user && !user.passwordHash) {
        throw new AppError(
          401,
          'OAUTH_ONLY_ACCOUNT',
          'This account uses Google Sign-In. Please continue with Google or reset your password.'
        );
      }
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
      res.clearCookie(REFRESH_COOKIE_NAME, {
        path: '/api/auth',
        secure: env.cookieSecure,
        sameSite: env.cookieSameSite,
      });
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
    res.clearCookie(REFRESH_COOKIE_NAME, {
      path: '/api/auth',
      secure: env.cookieSecure,
      sameSite: env.cookieSameSite,
    });
    return sendSuccess(res, { loggedOut: true });
  })
);

authRouter.get('/google/status', (_req, res) => {
  return sendSuccess(res, {
    configured: Boolean(env.googleClientId && env.googleClientSecret),
  });
});

authRouter.get(
  '/google',
  authRateLimiter,
  asyncHandler(async (_req, res) => {
    if (!env.googleClientId || !env.googleClientSecret) {
      throw new AppError(
        503,
        'GOOGLE_OAUTH_NOT_CONFIGURED',
        'Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.'
      );
    }

    const state = generateOpaqueToken(24);
    res.cookie(OAUTH_STATE_COOKIE, sha256(state), {
      httpOnly: true,
      secure: env.cookieSecure,
      sameSite: 'lax',
      path: '/api/auth/google',
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: env.googleClientId,
      redirect_uri: env.googleCallbackUrl,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      access_type: 'online',
      prompt: 'select_account',
    });

    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  })
);

authRouter.get(
  '/google/callback',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
    const stateCookieHash = req.cookies?.[OAUTH_STATE_COOKIE];

    res.clearCookie(OAUTH_STATE_COOKIE, { path: '/api/auth/google' });

    const primaryFrontend = env.frontendUrl.split(',')[0].trim();
    if (oauthError) {
      return res.redirect(`${primaryFrontend}/login?error=${encodeURIComponent(oauthError)}`);
    }

    if (!env.googleClientId || !env.googleClientSecret) {
      return res.redirect(`${primaryFrontend}/login?error=google_not_configured`);
    }

    if (!code || !state || !stateCookieHash || sha256(state) !== stateCookieHash) {
      return res.redirect(`${primaryFrontend}/login?error=invalid_oauth_state`);
    }

    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.googleClientId,
        client_secret: env.googleClientSecret,
        redirect_uri: env.googleCallbackUrl,
        grant_type: 'authorization_code',
      }),
    });

    const tokenJson = (await tokenResp.json()) as { access_token?: string; error?: string };
    if (!tokenResp.ok || !tokenJson.access_token) {
      return res.redirect(`${primaryFrontend}/login?error=google_token_exchange_failed`);
    }

    const profileResp = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const profile = (await profileResp.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email || !profile.email_verified) {
      return res.redirect(`${primaryFrontend}/login?error=google_unverified_email`);
    }

    const normalizedEmail = profile.email.toLowerCase().trim();
    let user = await prisma.user.findFirst({
      where: {
        OR: [{ googleId: profile.sub }, { email: normalizedEmail }],
      },
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: normalizedEmail,
          name: profile.name?.trim() || normalizedEmail.split('@')[0],
          googleId: profile.sub,
          avatarUrl: profile.picture,
        },
      });
    } else if (!user.googleId || (profile.picture && user.avatarUrl !== profile.picture)) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: user.googleId ?? profile.sub,
          avatarUrl: profile.picture ?? user.avatarUrl,
        },
      });
    }

    const { rawRefresh } = await issueSessionTokens(user, undefined, {
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        event: 'AUTH_GOOGLE_LOGIN',
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    });

    setRefreshCookie(res, rawRefresh);
    return res.redirect(`${primaryFrontend}/auth/callback`);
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
