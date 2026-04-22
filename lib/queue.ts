import { Queue } from "bullmq";
import IORedis from "ioredis";

import type { ScanJobPayload } from "@/lib/scan-service";

export const SCAN_QUEUE_NAME = "env-secrets-scan-jobs";

let redisConnection: IORedis | null | undefined;
let queue: Queue<ScanJobPayload> | null | undefined;

export function getRedisConnection(): IORedis | null {
  if (redisConnection === undefined) {
    if (!process.env.REDIS_URL) {
      redisConnection = null;
    } else {
      redisConnection = new IORedis(process.env.REDIS_URL, {
        maxRetriesPerRequest: null,
      });
    }
  }

  return redisConnection;
}

export function getScanQueue(): Queue<ScanJobPayload> | null {
  if (queue === undefined) {
    const connection = getRedisConnection();
    queue = connection
      ? new Queue<ScanJobPayload>(SCAN_QUEUE_NAME, {
          connection,
        })
      : null;
  }

  return queue;
}

export async function enqueueScanJob(payload: ScanJobPayload) {
  const scanQueue = getScanQueue();
  if (!scanQueue) {
    return null;
  }

  return scanQueue.add("scan-repository", payload, {
    attempts: 2,
    backoff: {
      type: "exponential",
      delay: 3000,
    },
    removeOnComplete: {
      count: 1000,
    },
    removeOnFail: {
      count: 1000,
    },
  });
}
