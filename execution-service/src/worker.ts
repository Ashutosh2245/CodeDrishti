import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.env') });
dotenv.config();
import { EXECUTION_QUEUE_NAME } from './queues/executionQueue.js';
import { startExecutionWorker } from './workers/executionWorker.js';

const { worker, connection } = startExecutionWorker();
console.log('[execution-worker] Listening on queue:', EXECUTION_QUEUE_NAME);

const shutdown = async () => {
  await worker.close();
  await connection.quit();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
