import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { openApiSpec } from './config/swagger.js';
import { generalRateLimiter } from './middleware/rateLimit.js';
import { globalErrorHandler, sendError, sendSuccess } from './utils/errors.js';
import { authRouter } from './routes/auth.routes.js';
import { usersRouter } from './routes/users.routes.js';
import { projectsRouter } from './routes/projects.routes.js';
import { codeRouter } from './routes/code.routes.js';
import { aiRouter } from './routes/ai.routes.js';
import { historyRouter } from './routes/history.routes.js';
import { githubRouter } from './routes/github.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
        },
      },
    })
  );

  app.use(
    cors({
      origin: env.frontendUrl,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', generalRateLimiter);

  app.get('/api/health', (_req, res) => {
    return sendSuccess(res, {
      status: 'ok',
      service: 'codedrishti-backend',
      timestamp: new Date().toISOString(),
      aiProviderConfigured: Boolean(
        process.env.GEMINI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim()
      ),
    });
  });

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.get('/api/docs.json', (_req, res) => res.json(openApiSpec));

  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/projects', projectsRouter);
  app.use('/api/code', codeRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/history', historyRouter);
  app.use('/api/github', githubRouter);

  app.use('/api/*', (_req, res) => {
    return sendError(res, 404, 'NOT_FOUND', 'API endpoint not found');
  });

  app.use(globalErrorHandler);
  return app;
}
