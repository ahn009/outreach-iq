import type { Prisma } from "../../generated/prisma/client.js";
import type {
  AuthenticationRateLimitDecision,
  AuthenticationRateLimitRepository,
} from "../identity-contracts.js";

interface RateLimitRow {
  readonly count: number;
  readonly expiresAt: Date;
}

export class PrismaAuthenticationRateLimitRepository implements AuthenticationRateLimitRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async consume(
    key: string,
    limit: number,
    windowMilliseconds: number,
  ): Promise<AuthenticationRateLimitDecision> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + windowMilliseconds);
    const [row] = await this.client.$queryRaw<RateLimitRow[]>`
      INSERT INTO "authentication_rate_limits" (
        "key",
        "count",
        "window_started_at",
        "expires_at",
        "updated_at"
      )
      VALUES (${key}, 1, ${now}, ${expiresAt}, ${now})
      ON CONFLICT ("key") DO UPDATE
      SET
        "count" = CASE
          WHEN "authentication_rate_limits"."expires_at" <= ${now} THEN 1
          ELSE LEAST(
            "authentication_rate_limits"."count" + 1,
            ${limit + 1}
          )
        END,
        "window_started_at" = CASE
          WHEN "authentication_rate_limits"."expires_at" <= ${now} THEN ${now}
          ELSE "authentication_rate_limits"."window_started_at"
        END,
        "expires_at" = CASE
          WHEN "authentication_rate_limits"."expires_at" <= ${now} THEN ${expiresAt}
          ELSE "authentication_rate_limits"."expires_at"
        END,
        "updated_at" = ${now}
      RETURNING
        "count",
        "expires_at" AS "expiresAt"
    `;

    if (row === undefined) {
      throw new Error("Authentication rate limit state was not returned.");
    }

    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((row.expiresAt.getTime() - now.getTime()) / 1_000),
    );

    return {
      allowed: row.count <= limit,
      remaining: Math.max(0, limit - row.count),
      retryAfterSeconds,
    };
  }

  public async deleteExpired(before: Date): Promise<number> {
    const result = await this.client.authenticationRateLimit.deleteMany({
      where: {
        expiresAt: {
          lte: before,
        },
      },
    });

    return result.count;
  }
}
