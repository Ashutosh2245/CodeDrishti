import http from 'node:http';
import { WebSocketServer } from 'ws';
import { prisma } from '@codedrishti/database';
import { closeExecutionQueue } from '@codedrishti/execution-service';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { verifyAccessToken } from './utils/crypto.js';

const app = createApp();
const server = http.createServer(app);

// Authenticated WebSocket gateway for real-time workspace status & tutor events
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws, req) => {
  const url = new URL(req.url || '/ws', `http://${req.headers.host}`);
  const token = url.searchParams.get('token');
  if (!token) {
    ws.close(4001, 'Unauthorized');
    return;
  }
  try {
    const user = verifyAccessToken(token);
    ws.send(JSON.stringify({ type: 'connected', userId: user.sub }));
  } catch {
    ws.close(4001, 'Invalid token');
    return;
  }

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as { type?: string };
      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
      }
    } catch {
      // ignore malformed frames
    }
  });
});

server.listen(env.port, () => {
  console.log(`[codedrishti-backend] Listening on http://localhost:${env.port}`);
  console.log(`[codedrishti-backend] OpenAPI docs at http://localhost:${env.port}/api/docs`);
});

const shutdown = async () => {
  console.log('[codedrishti-backend] Shutting down gracefully...');
  wss.close();
  server.close();
  await closeExecutionQueue();
  await prisma.$disconnect();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
