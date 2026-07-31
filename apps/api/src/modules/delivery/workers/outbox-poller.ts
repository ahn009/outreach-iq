import type { Logger } from "pino";

import type { OutboxRelay } from "../outbox-relay.js";

export class OutboxPoller {
  private activeRun: Promise<void> | null = null;
  private stopped = true;
  private timer: NodeJS.Timeout | null = null;

  public constructor(
    private readonly relay: OutboxRelay,
    private readonly logger: Logger,
    private readonly intervalMs: number,
  ) {
    if (
      !Number.isSafeInteger(intervalMs) ||
      intervalMs < 100 ||
      intervalMs > 60_000
    ) {
      throw new Error(
        "The delivery outbox poll interval must be between 100ms and 60s.",
      );
    }
  }

  public start(): void {
    if (!this.stopped) {
      return;
    }
    this.stopped = false;
    this.schedule(0);
  }

  public async close(): Promise<void> {
    this.stopped = true;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    await this.activeRun;
  }

  private schedule(delayMs: number): void {
    if (this.stopped) {
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      this.activeRun = this.runOnce();
    }, delayMs);
  }

  private async runOnce(): Promise<void> {
    try {
      const result = await this.relay.runOnce();
      if (
        result.published > 0 ||
        result.failed > 0 ||
        result.deadLettered > 0
      ) {
        this.logger.info(result, "Delivery outbox polling completed");
      }
    } catch (error: unknown) {
      this.logger.error(
        {
          error:
            error instanceof Error
              ? error.message.slice(0, 500)
              : "Unknown outbox polling failure",
        },
        "Delivery outbox polling failed",
      );
    } finally {
      this.activeRun = null;
      this.schedule(this.intervalMs);
    }
  }
}
