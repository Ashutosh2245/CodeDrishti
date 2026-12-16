import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AIProviderNotConfiguredError, AIProviderRequestError } from '@codedrishti/ai-engine';

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function sendSuccess<T>(res: Response, data: T, statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    data,
  });
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown
) {
  return res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  });
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function globalErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid request payload', err.flatten());
  }

  if (err instanceof AIProviderNotConfiguredError) {
    return sendError(res, 503, err.code, err.message);
  }

  if (err instanceof AIProviderRequestError) {
    return sendError(res, 502, err.code, err.message);
  }

  const message =
    process.env.NODE_ENV === 'production'
      ? 'An unexpected internal error occurred'
      : err instanceof Error
      ? err.message
      : 'Unknown error';

  console.error('[backend:error]', err);
  return sendError(res, 500, 'INTERNAL_SERVER_ERROR', message);
}
