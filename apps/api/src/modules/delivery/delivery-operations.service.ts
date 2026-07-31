import type { Job, Queue } from "bullmq";

import type { DeliveryQueues } from "./queues/delivery-queues.js";

const safeFailure = (value: string | undefined): string | null =>
  value === undefined ? null : value.slice(0, 500);

const toJobSummary = (job: Job<unknown>) => ({
  attemptsMade: job.attemptsMade,
  deliveryId:
    typeof job.data === "object" &&
    job.data !== null &&
    "deliveryId" in job.data &&
    typeof job.data.deliveryId === "string"
      ? job.data.deliveryId
      : null,
  failedReason: safeFailure(job.failedReason),
  id: job.id ?? null,
  name: job.name,
  processedOn: job.processedOn ?? null,
  timestamp: job.timestamp,
});

const queueSummary = async <Data>(queue: Queue<Data>) => {
  const [counts, jobs] = await Promise.all([
    queue.getJobCounts("active", "delayed", "failed", "waiting"),
    queue.getJobs(["active", "delayed", "failed", "waiting"], 0, 49, true),
  ]);
  return {
    counts,
    jobs: jobs.map(toJobSummary),
    name: queue.name,
  };
};

export class DeliveryOperationsService {
  public constructor(private readonly queues: DeliveryQueues | null) {}

  public async status() {
    if (this.queues === null) {
      return { available: false, queues: [] };
    }
    return {
      available: true,
      queues: await Promise.all([
        queueSummary(this.queues.delivery),
        queueSummary(this.queues.retry),
        queueSummary(this.queues.webhook),
        queueSummary(this.queues.bounce),
        queueSummary(this.queues.reply),
        queueSummary(this.queues.tracking),
        queueSummary(this.queues.deadLetter),
      ]),
    };
  }
}
