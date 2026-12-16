import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@codedrishti/database';
import { parseAndAnalyzeAST } from '@codedrishti/code-engine';
import { executeMultiAgentPipeline, getLLMProvider } from '@codedrishti/ai-engine';
import { analyzeDeterministicComplexity } from '@codedrishti/code-engine';
import type { SupportedLanguage } from '@codedrishti/shared';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { decryptSecret, encryptSecret } from '../utils/crypto.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/errors.js';

export const githubRouter = Router();

function inferLanguageFromPath(filePath: string): SupportedLanguage | null {
  if (filePath.endsWith('.java')) return 'java';
  if (filePath.endsWith('.py')) return 'python';
  if (filePath.endsWith('.cpp') || filePath.endsWith('.cc') || filePath.endsWith('.hpp')) return 'cpp';
  if (filePath.endsWith('.js') || filePath.endsWith('.mjs') || filePath.endsWith('.cjs')) return 'javascript';
  return null;
}

githubRouter.get(
  '/status',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { githubUsername: true, githubTokenEnc: true },
    });
    return sendSuccess(res, {
      oauthConfigured: Boolean(env.githubClientId && env.githubClientSecret),
      connected: Boolean(user?.githubTokenEnc),
      githubUsername: user?.githubUsername ?? null,
    });
  })
);

githubRouter.get(
  '/connect-url',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!env.githubClientId || !env.githubClientSecret) {
      throw new AppError(
        503,
        'GITHUB_OAUTH_NOT_CONFIGURED',
        'Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in .env to enable GitHub OAuth.'
      );
    }
    const state = Buffer.from(JSON.stringify({ userId: req.user!.id })).toString('base64url');
    const url = `https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(
      env.githubClientId
    )}&redirect_uri=${encodeURIComponent(env.githubCallbackUrl)}&scope=read:user,public_repo&state=${state}`;
    return sendSuccess(res, { url });
  })
);

githubRouter.get(
  '/callback',
  asyncHandler(async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    if (!code || !state || !env.githubClientId || !env.githubClientSecret) {
      throw new AppError(400, 'INVALID_GITHUB_CALLBACK', 'Invalid GitHub OAuth callback');
    }
    const parsedState = JSON.parse(Buffer.from(state, 'base64url').toString('utf8')) as {
      userId: string;
    };

    const tokenResp = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: env.githubClientId,
        client_secret: env.githubClientSecret,
        code,
      }),
    });
    const tokenData = (await tokenResp.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      throw new AppError(400, 'GITHUB_TOKEN_EXCHANGE_FAILED', 'Failed to exchange GitHub code');
    }

    const userResp = await fetch('https://api.github.com/user', {
      headers: { Authorization: `Bearer ${tokenData.access_token}`, 'User-Agent': 'CodeDrishti' },
    });
    const ghUser = (await userResp.json()) as { login?: string };

    await prisma.user.update({
      where: { id: parsedState.userId },
      data: {
        githubUsername: ghUser.login ?? 'github-user',
        githubTokenEnc: encryptSecret(tokenData.access_token),
      },
    });

    const primaryFrontend = env.frontendUrl.split(',')[0].trim();
    return res.redirect(`${primaryFrontend}/settings?github=connected`);
  })
);

githubRouter.get(
  '/repos',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { githubTokenEnc: true },
    });
    if (!user?.githubTokenEnc) {
      throw new AppError(400, 'GITHUB_NOT_CONNECTED', 'Connect GitHub account first');
    }
    const token = decryptSecret(user.githubTokenEnc);
    const resp = await fetch('https://api.github.com/user/repos?sort=updated&per_page=30', {
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'CodeDrishti' },
    });
    const repos = await resp.json();
    return sendSuccess(res, { repos });
  })
);

const AnalyzeRepoFilesSchema = z.object({
  owner: z.string().min(1),
  repo: z.string().min(1),
  paths: z.array(z.string().min(1)).min(1).max(10),
});

// Static AST + optional AI bug scan — NEVER executes repository code automatically
githubRouter.post(
  '/analyze-files',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = AnalyzeRepoFilesSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { githubTokenEnc: true },
    });
    if (!user?.githubTokenEnc) {
      throw new AppError(400, 'GITHUB_NOT_CONNECTED', 'Connect GitHub account first');
    }
    const token = decryptSecret(user.githubTokenEnc);

    const reports = [];
    for (const filePath of body.paths) {
      const lang = inferLanguageFromPath(filePath);
      if (!lang) {
        reports.push({ path: filePath, skipped: true, reason: 'Unsupported language extension' });
        continue;
      }

      const fileResp = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(body.owner)}/${encodeURIComponent(
          body.repo
        )}/contents/${filePath}`,
        { headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'CodeDrishti', Accept: 'application/vnd.github.raw+json' } }
      );
      const sourceCode = await fileResp.text();
      const ast = await parseAndAnalyzeAST(sourceCode, lang);
      const deterministicComplexity = analyzeDeterministicComplexity(sourceCode, ast);

      let aiBugSummary = null;
      try {
        const provider = getLLMProvider();
        const pipeline = await executeMultiAgentPipeline({
          provider,
          language: lang,
          code: sourceCode,
          level: 'INTERMEDIATE',
          languageMode: 'ENGLISH',
          requestedTasks: ['understand', 'debug', 'complexity'],
          ast,
          deterministicComplexity,
        });
        aiBugSummary = pipeline;
      } catch {
        // Static AST report still returned if AI key is not set
      }

      reports.push({
        path: filePath,
        language: lang,
        ast,
        deterministicComplexity,
        aiAnalysis: aiBugSummary,
        autoExecuted: false,
      });
    }

    return sendSuccess(res, { repo: `${body.owner}/${body.repo}`, reports });
  })
);
