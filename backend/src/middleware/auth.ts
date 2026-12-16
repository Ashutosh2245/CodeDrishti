import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

  if (!token) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is required'));
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
    };
    return next();
  } catch {
    return next(new AppError(401, 'INVALID_TOKEN', 'Access token is invalid or expired'));
  }
}
