import { Worker } from "bullmq";
import { getRedisConnection, type ScanJobPayload } from "@/lib/queue";
import { processScanJob } from "@/lib/scan-runner";

async function main() {
  const connection = getRedisConnection();
  if (!connection) {
    throw new Error("REDIS_URL is not configured. Worker cannot start.");
  }

  const worker = new Worker<ScanJobPayload>(
    "scan-jobs",
    async (job) => {
      await processScanJob(job.data);
    },
    { connection }
  );

  worker.on("completed", (job) => {
    console.log(`Scan job completed: ${job.id}`);
  });

  worker.on("failed", (job, error) => {
    console.error(`Scan job failed: ${job?.id}`, error.message);
  });

  console.log("Env Secrets Scanner worker online.");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
