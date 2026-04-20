import { Queue } from "bullmq";
import IORedis from "ioredis";
import type { ScanJob } from "@/lib/scan-runner";

const SCAN_QUEUE_NAME = "repo-secret-scans";

let redisClient: IORedis | null = null;
let scanQueue: Queue<ScanJob> | null = null;

export function hasRedisQueue() {
  return Boolean(process.env.REDIS_URL);
}

function getRedisClient() {
  if (!process.env.REDIS_URL) {
    return null;
  }

  if (!redisClient) {
    redisClient = new IORedis(process.env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false
    });
  }

  return redisClient;
}

export function getScanQueue() {
  if (!hasRedisQueue()) {
    return null;
  }

  if (!scanQueue) {
    const connection = getRedisClient();
    if (!connection) {
      return null;
    }

    scanQueue = new Queue<ScanJob>(SCAN_QUEUE_NAME, { connection });
  }

  return scanQueue;
}

export async function enqueueScanJob(job: ScanJob) {
  const queue = getScanQueue();
  if (!queue) {
    return null;
  }

  return queue.add(job.type, job, {
    attempts: 3,
    removeOnComplete: {
      age: 24 * 60 * 60,
      count: 500
    },
    removeOnFail: {
      age: 7 * 24 * 60 * 60,
      count: 500
    },
    backoff: {
      type: "exponential",
      delay: 2_000
    }
  });
}

export { SCAN_QUEUE_NAME };
