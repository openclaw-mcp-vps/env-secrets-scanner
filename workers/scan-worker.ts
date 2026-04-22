import { Worker } from "bullmq";

import { getRedisConnection, SCAN_QUEUE_NAME } from "@/lib/queue";
import { runScanJob, type ScanJobPayload } from "@/lib/scan-service";

const connection = getRedisConnection();

if (!connection) {
  throw new Error("REDIS_URL is required to run scan worker");
}

const worker = new Worker<ScanJobPayload>(
  SCAN_QUEUE_NAME,
  async (job) => {
    await runScanJob(job.data);
  },
  {
    connection,
    concurrency: 2,
  },
);

worker.on("ready", () => {
  console.log("scan-worker ready");
});

worker.on("completed", (job) => {
  console.log(`scan-worker completed job ${job.id}`);
});

worker.on("failed", (job, error) => {
  console.error(`scan-worker failed job ${job?.id}`, error);
});

process.on("SIGINT", async () => {
  await worker.close();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await worker.close();
  process.exit(0);
});
