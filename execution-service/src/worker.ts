import 'dotenv/config';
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
