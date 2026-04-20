import { Worker } from "bullmq";
import IORedis from "ioredis";
import { executeScanJob, type ScanJob } from "../lib/scan-runner";
import { SCAN_QUEUE_NAME } from "../lib/queue";

if (!process.env.REDIS_URL) {
  throw new Error("REDIS_URL is required to run the scan worker.");
}

const connection = new IORedis(process.env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false
});

const worker = new Worker<ScanJob>(
  SCAN_QUEUE_NAME,
  async (job) => {
    await executeScanJob(job.data);
  },
  { connection, concurrency: 3 }
);

worker.on("ready", () => {
  console.log(`[scan-worker] listening on queue ${SCAN_QUEUE_NAME}`);
});

worker.on("completed", (job) => {
  console.log(`[scan-worker] completed ${job.id} (${job.name})`);
});

worker.on("failed", (job, error) => {
  console.error(`[scan-worker] failed ${job?.id ?? "unknown"}:`, error.message);
});

process.on("SIGINT", async () => {
  await worker.close();
  await connection.quit();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await worker.close();
  await connection.quit();
  process.exit(0);
});
