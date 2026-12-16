import 'dotenv/config';
import { Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { EXECUTION_QUEUE_NAME, type ExecutionJobPayload } from '../queues/executionQueue.js';
import { executeCodeInSandbox } from '../sandbox/executionRunner.js';
import { runDryRunTrace } from '../tracers/dryRunRunner.js';

export function startExecutionWorker() {
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
  const concurrency = Math.max(1, Math.min(16, Number(process.env.EXECUTION_CONCURRENCY) || 4));
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });

  const worker = new Worker<ExecutionJobPayload>(
    EXECUTION_QUEUE_NAME,
    async (job) => {
      const { kind, language, code, stdin, maxSteps } = job.data;
      if (kind === 'execute') {
        return executeCodeInSandbox(language, code, stdin);
      }
      return runDryRunTrace(language, code, stdin, maxSteps);
    },
    {
      connection,
      concurrency,
      limiter: {
        max: concurrency * 4,
        duration: 1000,
      },
    }
  );

  worker.on('completed', (job) => {
    console.log(`[execution-worker] Job ${job.id} (${job.data.kind}/${job.data.language}) completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[execution-worker] Job ${job?.id} failed:`, err.message);
  });

  return { worker, connection };
}

// Start worker if executed directly as entrypoint
const isMain = process.argv[1]?.endsWith('worker.js') || process.argv[1]?.endsWith('worker.ts');
if (isMain) {
  const { worker, connection } = startExecutionWorker();
  console.log('[execution-worker] Started and listening on queue:', EXECUTION_QUEUE_NAME);
  const shutdown = async () => {
    await worker.close();
    await connection.quit();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
