import { Queue } from "bullmq";
import IORedis from "ioredis";

export type ScanJobPayload = {
  scanRunId: string;
  sessionToken: string;
  repoFullName: string;
  triggerSource: "manual" | "webhook";
  commitSha?: string;
};

const globalForQueue = globalThis as unknown as {
  redisConnection: IORedis | undefined;
  scanQueue: Queue<ScanJobPayload> | undefined;
};

function createRedisConnection() {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    return null;
  }

  return new IORedis(redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false
  });
}

export function getRedisConnection() {
  if (globalForQueue.redisConnection !== undefined) {
    return globalForQueue.redisConnection;
  }

  globalForQueue.redisConnection = createRedisConnection() ?? undefined;
  return globalForQueue.redisConnection;
}

export function getScanQueue() {
  if (globalForQueue.scanQueue) {
    return globalForQueue.scanQueue;
  }

  const connection = getRedisConnection();
  if (!connection) {
    return null;
  }

  globalForQueue.scanQueue = new Queue<ScanJobPayload>("scan-jobs", {
    connection,
    defaultJobOptions: {
      removeOnComplete: true,
      removeOnFail: 100,
      attempts: 2,
      backoff: {
        type: "exponential",
        delay: 1000
      }
    }
  });

  return globalForQueue.scanQueue;
}

export async function enqueueScanJob(payload: ScanJobPayload) {
  const queue = getScanQueue();
  if (!queue) {
    return null;
  }

  await queue.add("scan-repo", payload, {
    jobId: `scan:${payload.scanRunId}`
  });

  return true;
}
