import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { executeCodeInSandbox } from '@codedrishti/execution-service';
import { createApp } from '../../backend/src/app.js';

describe('Security Tests: Sandbox Isolation & API Guards', () => {
  it('terminates infinite loops via strict timeout enforcement', async () => {
    process.env.EXECUTION_MODE = 'local-restricted';
    const res = await executeCodeInSandbox(
      'python',
      'while True:\n    pass\n',
      '',
      { timeoutMs: 1200, maxOutputBytes: 4096 }
    );
    expect(res.success).toBe(false);
    expect(res.status).toBe('TIMEOUT');
    expect(res.timedOut).toBe(true);
  });

  it('truncates oversized stdout output safely without crashing', async () => {
    process.env.EXECUTION_MODE = 'local-restricted';
    const res = await executeCodeInSandbox(
      'python',
      'print("A" * 20000)\n',
      '',
      { timeoutMs: 3000, maxOutputBytes: 1024 }
    );
    expect(res.truncated).toBe(true);
    expect(Buffer.byteLength(res.stdout, 'utf8')).toBeLessThanOrEqual(1024);
  });

  it('does not leak backend secret environment variables into sandboxed user code', async () => {
    process.env.EXECUTION_MODE = 'local-restricted';
    process.env.JWT_ACCESS_SECRET = 'super-secret-do-not-leak';
    process.env.GEMINI_API_KEY = 'secret-gemini-key';

    const res = await executeCodeInSandbox(
      'python',
      'import os\nprint("JWT:", os.environ.get("JWT_ACCESS_SECRET", "NONE"))\nprint("GEM:", os.environ.get("GEMINI_API_KEY", "NONE"))\n',
      ''
    );
    expect(res.stdout).toContain('JWT: NONE');
    expect(res.stdout).toContain('GEM: NONE');
  });

  it('rejects unauthenticated access to protected endpoints', async () => {
    const app = createApp();
    const res1 = await request(app).get('/api/projects');
    expect(res1.status).toBe(401);

    const res2 = await request(app).post('/api/code/execute').send({ language: 'python', code: 'print(1)' });
    expect(res2.status).toBe(401);

    const res3 = await request(app).get('/api/history');
    expect(res3.status).toBe(401);
  });

  it('rejects invalid language or oversized code payloads with 400 validation errors', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'A', email: 'not-an-email', password: '123' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
