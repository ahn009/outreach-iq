import { describe, expect, it } from "vitest";

import {
  RedisDeliveryRateLimiter,
  type RedisEvalClient,
} from "../src/modules/delivery/queues/redis-rate-limiter.js";

class FakeRedis implements RedisEvalClient {
  public arguments: readonly (number | string)[] = [];
  public result: unknown = [1, 0];

  public eval(
    _script: string,
    _numberOfKeys: number,
    ...arguments_: readonly (number | string)[]
  ): Promise<unknown> {
    this.arguments = arguments_;
    return Promise.resolve(this.result);
  }
}

describe("Redis delivery rate limiter", () => {
  it("reserves provider, sender, and domain capacity atomically", async () => {
    const redis = new FakeRedis();
    const limiter = new RedisDeliveryRateLimiter(
      redis,
      "outreach-iq:test:delivery",
    );
    await expect(
      limiter.acquire({
        domain: "example.test",
        domainLimit: 5,
        domainWindowMs: 60_000,
        provider: "gmail",
        providerLimit: 100,
        providerWindowMs: 60_000,
        senderDailyLimit: 100,
        senderHourlyLimit: 20,
        senderIdentityId: crypto.randomUUID(),
      }),
    ).resolves.toEqual({ allowed: true, retryAfterMs: 0 });
    expect(redis.arguments.slice(0, 4)).toEqual([
      expect.stringContaining(":provider:gmail"),
      expect.stringContaining(":sender:"),
      expect.stringContaining(":sender:"),
      expect.stringContaining(":domain:example.test"),
    ]);
  });

  it("returns the shared retry delay without consuming a send attempt", async () => {
    const redis = new FakeRedis();
    redis.result = [0, 12_345];
    const limiter = new RedisDeliveryRateLimiter(redis, "test");
    await expect(
      limiter.acquire({
        domain: "example.test",
        domainLimit: 1,
        domainWindowMs: 60_000,
        provider: "gmail",
        providerLimit: 1,
        providerWindowMs: 60_000,
        senderDailyLimit: 1,
        senderHourlyLimit: 1,
        senderIdentityId: crypto.randomUUID(),
      }),
    ).resolves.toEqual({ allowed: false, retryAfterMs: 12_345 });
  });
});
