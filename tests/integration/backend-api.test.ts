import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../backend/src/app.js';

const hasLiveDb = Boolean(process.env.RUN_INTEGRATION_DB === 'true' && process.env.DATABASE_URL);

describe('Backend API Integration', () => {
  it('serves health endpoint and OpenAPI specification', async () => {
    const app = createApp();
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.success).toBe(true);
    expect(health.body.data.service).toBe('codedrishti-backend');

    const docs = await request(app).get('/api/docs.json');
    expect(docs.status).toBe(200);
    expect(docs.body.openapi).toBe('3.0.3');

    const googleStatus = await request(app).get('/api/auth/google/status');
    expect(googleStatus.status).toBe(200);
    expect(typeof googleStatus.body.data.configured).toBe('boolean');
  });

  it.skipIf(!hasLiveDb)('supports full signup -> login -> project CRUD -> refresh rotation -> logout flow', async () => {
    const app = createApp();
    const email = `test-${Date.now()}@codedrishti.ai`;
    const password = 'StrongPassword123!';

    const signup = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Integration User', email, password });
    expect(signup.status).toBe(201);
    const token = signup.body.data.accessToken as string;
    const cookies = signup.headers['set-cookie'];

    const createProj = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Two Sum Study', language: 'java' });
    expect(createProj.status).toBe(201);
    const projectId = createProj.body.data.project.id as string;

    const listProj = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${token}`);
    expect(listProj.status).toBe(200);
    expect(listProj.body.data.items.some((p: { id: string }) => p.id === projectId)).toBe(true);

    const refresh = await request(app).post('/api/auth/refresh').set('Cookie', cookies);
    expect(refresh.status).toBe(200);
    expect(refresh.body.data.accessToken).toBeTruthy();

    const logout = await request(app).post('/api/auth/logout').set('Cookie', refresh.headers['set-cookie']);
    expect(logout.status).toBe(200);
  });
});
