import type { EmailProvider } from "@outreach-iq/database";

const ATOMIC_LIMIT_SCRIPT = `
local blocked_ttl = 0
for index = 1, #KEYS do
  local argument_index = ((index - 1) * 2) + 1
  local limit = tonumber(ARGV[argument_index])
  local current = tonumber(redis.call("GET", KEYS[index]) or "0")
  if current >= limit then
    local ttl = redis.call("PTTL", KEYS[index])
    if ttl > blocked_ttl then
      blocked_ttl = ttl
    end
  end
end
if blocked_ttl > 0 then
  return {0, blocked_ttl}
end
for index = 1, #KEYS do
  local argument_index = ((index - 1) * 2) + 1
  local duration = tonumber(ARGV[argument_index + 1])
  local current = redis.call("INCR", KEYS[index])
  if current == 1 or redis.call("PTTL", KEYS[index]) < 0 then
    redis.call("PEXPIRE", KEYS[index], duration)
  end
end
return {1, 0}
`;

const HOUR_MS = 60 * 60 * 1_000;
const DAY_MS = 24 * HOUR_MS;

export interface RedisEvalClient {
  eval(
    script: string,
    numberOfKeys: number,
    ...arguments_: readonly (number | string)[]
  ): Promise<unknown>;
}

export interface DeliveryRateLimitRequest {
  readonly domain: string;
  readonly domainLimit: number;
  readonly domainWindowMs: number;
  readonly provider: EmailProvider;
  readonly providerLimit: number;
  readonly providerWindowMs: number;
  readonly senderDailyLimit: number;
  readonly senderHourlyLimit: number;
  readonly senderIdentityId: string;
}

export interface DeliveryRateLimitDecision {
  readonly allowed: boolean;
  readonly retryAfterMs: number;
}

const positiveInteger = (value: number, name: string): number => {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return value;
};

const resultNumber = (value: unknown): number => {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(parsed)) {
    throw new Error("Redis returned an invalid rate-limit result.");
  }
  return parsed;
};

export class RedisDeliveryRateLimiter {
  public constructor(
    private readonly redis: RedisEvalClient,
    private readonly prefix: string,
  ) {}

  public async acquire(
    request: DeliveryRateLimitRequest,
  ): Promise<DeliveryRateLimitDecision> {
    const limits = [
      {
        duration: positiveInteger(request.providerWindowMs, "providerWindowMs"),
        key: `${this.prefix}:provider:${request.provider}`,
        limit: positiveInteger(request.providerLimit, "providerLimit"),
      },
      {
        duration: HOUR_MS,
        key: `${this.prefix}:sender:${request.senderIdentityId}:hour`,
        limit: positiveInteger(request.senderHourlyLimit, "senderHourlyLimit"),
      },
      {
        duration: DAY_MS,
        key: `${this.prefix}:sender:${request.senderIdentityId}:day`,
        limit: positiveInteger(request.senderDailyLimit, "senderDailyLimit"),
      },
      {
        duration: positiveInteger(request.domainWindowMs, "domainWindowMs"),
        key: `${this.prefix}:domain:${request.domain.toLowerCase()}`,
        limit: positiveInteger(request.domainLimit, "domainLimit"),
      },
    ];
    const result = await this.redis.eval(
      ATOMIC_LIMIT_SCRIPT,
      limits.length,
      ...limits.map(({ key }) => key),
      ...limits.flatMap(({ duration, limit }) => [limit, duration]),
    );
    if (!Array.isArray(result) || result.length !== 2) {
      throw new Error("Redis returned an invalid rate-limit response.");
    }
    return {
      allowed: resultNumber(result[0]) === 1,
      retryAfterMs: Math.max(0, resultNumber(result[1])),
    };
  }
}
