import { Queue, QueueEvents } from 'bullmq';
import { Redis } from 'ioredis';
import type { ExecutionResult, ExecutionTrace, SupportedLanguage } from '@codedrishti/shared';
import { executeCodeInSandbox } from '../sandbox/executionRunner.js';
import { runDryRunTrace } from '../tracers/dryRunRunner.js';

export const EXECUTION_QUEUE_NAME = 'codedrishti-execution';

export interface ExecutionJobPayload {
  kind: 'execute' | 'dry-run';
  language: SupportedLanguage;
  code: string;
  stdin: string;
  maxSteps?: number;
}

let queueInstance: Queue<ExecutionJobPayload> | null = null;
let queueEventsInstance: QueueEvents | null = null;
let redisConn: Redis | null = null;

function getRedisConnection(): Redis | null {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  if (!redisConn) {
    redisConn = new Redis(url, {
      maxRetriesPerRequest: null,
      lazyConnect: true,
      connectTimeout: 2000,
      retryStrategy: () => null,
    });
    redisConn.on('error', () => {
      // Handled gracefully when checking availability
    });
  }
  return redisConn;
}

export async function isQueueAvailable(): Promise<boolean> {
  const conn = getRedisConnection();
  if (!conn) return false;
  try {
    if (conn.status === 'wait') {
      await conn.connect();
    }
    const pong = await conn.ping();
    return pong === 'PONG';
  } catch {
    return false;
  }
}

export async function enqueueExecutionJob(
  payload: ExecutionJobPayload
): Promise<ExecutionResult | ExecutionTrace> {
  const useQueue = process.env.USE_EXECUTION_QUEUE === 'true' && (await isQueueAvailable());

  if (!useQueue || !redisConn) {
    // Run via isolated sandbox runner directly when dedicated queue worker mode isn't active
    if (payload.kind === 'execute') {
      return executeCodeInSandbox(payload.language, payload.code, payload.stdin);
    }
    return runDryRunTrace(payload.language, payload.code, payload.stdin, payload.maxSteps);
  }

  if (!queueInstance) {
    queueInstance = new Queue<ExecutionJobPayload>(EXECUTION_QUEUE_NAME, {
      connection: redisConn,
    });
    queueEventsInstance = new QueueEvents(EXECUTION_QUEUE_NAME, {
      connection: redisConn.duplicate(),
    });
  }

  const job = await queueInstance.add(payload.kind, payload, {
    removeOnComplete: 100,
    removeOnFail: 100,
  });

  const result = await job.waitUntilFinished(queueEventsInstance!, 20_000);
  return result as ExecutionResult | ExecutionTrace;
}

export async function closeExecutionQueue(): Promise<void> {
  await queueEventsInstance?.close().catch(() => undefined);
  await queueInstance?.close().catch(() => undefined);
  await redisConn?.quit().catch(() => undefined);
  queueEventsInstance = null;
  queueInstance = null;
  redisConn = null;
}
