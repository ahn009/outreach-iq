import {
  deliverySchema,
  senderIdentitySchema,
  type Delivery,
} from "@outreach-iq/database";
import { describe, expect, it, vi } from "vitest";

import { DeliveryStateMachine } from "../src/modules/delivery/delivery-state-machine.js";
import type { EmailProviderAdapter } from "../src/modules/delivery/providers/email-provider.js";
import type { GmailOAuthService } from "../src/modules/delivery/providers/gmail/gmail-oauth.service.js";
import { ProviderError } from "../src/modules/delivery/providers/provider-errors.js";
import type { RedisDeliveryRateLimiter } from "../src/modules/delivery/queues/redis-rate-limiter.js";
import type { SuppressionService } from "../src/modules/delivery/suppression.service.js";
import { DeliveryExecutor } from "../src/modules/delivery/workers/delivery-executor.js";
import { ApplicationError } from "../src/shared/errors/application-error.js";

const now = new Date("2026-07-31T08:00:00.000Z");
const scope = {
  organizationId: crypto.randomUUID(),
  workspaceId: crypto.randomUUID(),
};
const sender = senderIdentitySchema.parse({
  ...scope,
  createdAt: now,
  createdByUserId: null,
  credentialKeyVersion: 1,
  dailyQuota: 100,
  deletedAt: null,
  displayName: "Sender",
  email: "sender@example.test",
  encryptedRefreshToken: "encrypted",
  hourlyQuota: 20,
  id: crypto.randomUUID(),
  normalizedEmail: "sender@example.test",
  oauthScopes: ["https://www.googleapis.com/auth/gmail.send"],
  oauthSubject: "google-subject",
  provider: "gmail",
  refreshTokenAuthTag: "a".repeat(24),
  refreshTokenIv: "b".repeat(24),
  signature: null,
  status: "active",
  timezone: "UTC",
  updatedAt: now,
  version: 1,
});

const createAggregate = (status: Delivery["status"]): Delivery =>
  deliverySchema.parse({
    ...scope,
    attemptCount: status === "sending" ? 1 : 0,
    cancelledAt: null,
    contactId: crypto.randomUUID(),
    correlationId: crypto.randomUUID(),
    createdAt: now,
    createdByUserId: null,
    draftId: crypto.randomUUID(),
    draftVersionId: crypto.randomUUID(),
    id: crypto.randomUUID(),
    idempotencyKey: `executor-${crypto.randomUUID()}`,
    lastFailureCode: null,
    lastFailureReason: null,
    provider: "gmail",
    providerMessageId: null,
    providerThreadId: null,
    requestHash: "a".repeat(64),
    scheduledFor: now,
    scheduleMode: "immediate",
    schedulePolicy: {},
    scheduleTimezone: "UTC",
    senderIdentityId: sender.id,
    status,
    updatedAt: now,
    version: 1,
  });

const createHarness = (
  initialStatus: Delivery["status"],
  options: {
    readonly providerError?: ProviderError;
    readonly rateAllowed?: boolean;
    readonly suppressionError?: ApplicationError;
  } = {},
) => {
  let current = createAggregate(initialStatus);
  const attempts: Array<{
    readonly attemptNumber: number;
    readonly startedAt: Date;
    readonly status: string;
  }> =
    initialStatus === "sending"
      ? [
          {
            attemptNumber: 1,
            startedAt: new Date(now.getTime() - 600_000),
            status: "started",
          },
        ]
      : [];
  const deliveryRepositories = {
    attempts: {
      append: vi.fn((input: (typeof attempts)[number]) => {
        attempts.push(input);
        return Promise.resolve(input);
      }),
      list: vi.fn().mockImplementation(() => Promise.resolve(attempts)),
    },
    compliance: {
      find: vi.fn().mockResolvedValue({ id: crypto.randomUUID() }),
    },
    deliveries: {
      findById: vi.fn().mockImplementation(() => Promise.resolve(current)),
      updateProjection: vi.fn(
        (
          _scope: unknown,
          _id: string,
          _expectedVersion: number,
          input: Partial<Delivery>,
        ) => {
          current = deliverySchema.parse({
            ...current,
            ...input,
            updatedAt: now,
            version: current.version + 1,
          });
          return Promise.resolve(current);
        },
      ),
    },
    events: { append: vi.fn().mockResolvedValue({}) },
    messages: {
      findByDeliveryId: vi.fn().mockResolvedValue({
        bodyHtml: "<p>Hello</p>",
        bodyText: "Hello",
        deliveryId: current.id,
        recipientEmail: "recipient@example.test",
        recipientName: "Recipient",
        stableMessageId: `<${current.id}@example.test>`,
        subject: "Hello",
        unsubscribeUrl: "https://api.example.test/unsubscribe/token",
      }),
    },
    senderIdentities: {
      findById: vi.fn().mockResolvedValue(sender),
      update: vi.fn().mockResolvedValue({
        ...sender,
        status: "needs_reauthorization",
        version: 2,
      }),
    },
    suppressions: {},
  };
  const transactionRepositories = {
    delivery: deliveryRepositories,
    emailDrafts: {
      drafts: {
        findById: vi.fn().mockResolvedValue({
          contactId: current.contactId,
          currentVersionNumber: 1,
          id: current.draftId,
          status: "approved",
        }),
      },
      versions: {
        findByNumber: vi
          .fn()
          .mockResolvedValue({ id: current.draftVersionId, versionNumber: 1 }),
      },
    },
    leads: {
      contacts: {
        findById: vi.fn().mockResolvedValue({
          deletedAt: null,
          email: "recipient@example.test",
          id: current.contactId,
          normalizedEmail: "recipient@example.test",
          status: "active",
        }),
      },
    },
  };
  const unitOfWork = {
    execute: vi.fn(
      (_scope: unknown, work: (repositories: unknown) => Promise<unknown>) =>
        work(transactionRepositories),
    ),
  };
  const compliance = {
    validate: vi.fn().mockReturnValue({
      profile: { id: crypto.randomUUID() },
      recipientEmail: "recipient@example.test",
      sender,
    }),
  };
  const suppressions = {
    assertAllowed:
      options.suppressionError === undefined
        ? vi.fn().mockResolvedValue(undefined)
        : vi.fn().mockRejectedValue(options.suppressionError),
  };
  const rateLimiter = {
    acquire: vi
      .fn()
      .mockResolvedValue(
        options.rateAllowed === false
          ? { allowed: false, retryAfterMs: 5_000 }
          : { allowed: true, retryAfterMs: 0 },
      ),
  };
  const gmailOAuth = {
    getAccessToken: vi.fn().mockResolvedValue("access-token"),
    invalidateAccessToken: vi.fn(),
  };
  const providerSend = vi.fn<EmailProviderAdapter["send"]>();
  if (options.providerError === undefined) {
    providerSend.mockResolvedValue({
      latencyMs: 25,
      providerMessageId: "gmail-message",
      providerResponse: { id: "gmail-message" },
      providerThreadId: "gmail-thread",
    });
  } else {
    providerSend.mockRejectedValue(options.providerError);
  }
  const provider = { send: providerSend };
  const providers = { get: vi.fn().mockReturnValue(provider) };
  const executor = new DeliveryExecutor(
    deliveryRepositories as never,
    unitOfWork as never,
    compliance,
    suppressions as unknown as SuppressionService,
    rateLimiter as unknown as RedisDeliveryRateLimiter,
    gmailOAuth as unknown as GmailOAuthService,
    providers,
    new DeliveryStateMachine(),
    {
      ambiguousRecoveryMs: 300_000,
      domainLimit: 20,
      domainWindowMs: 60_000,
      providerLimit: 100,
      providerWindowMs: 60_000,
    },
    () => now,
  );
  return {
    attempts,
    current: () => current,
    deliveryRepositories,
    executor,
    gmailOAuth,
    provider,
    rateLimiter,
  };
};

describe("delivery executor", () => {
  it("revalidates, throttles, sends, and records immutable success history", async () => {
    const harness = createHarness("pending");
    await expect(
      harness.executor.execute({
        deliveryId: harness.current().id,
        ...scope,
      }),
    ).resolves.toEqual({
      outcome: "sent",
      retryAfterMs: null,
      retryable: false,
    });
    expect(harness.current()).toMatchObject({
      attemptCount: 1,
      providerMessageId: "gmail-message",
      providerThreadId: "gmail-thread",
      status: "sent",
    });
    expect(harness.rateLimiter.acquire).toHaveBeenCalledWith(
      expect.objectContaining({
        domain: "example.test",
        senderIdentityId: sender.id,
      }),
    );
    expect(harness.provider.send).toHaveBeenCalledOnce();
    const providerMessage = harness.provider.send.mock.calls[0]?.[0];
    expect(providerMessage?.recipientEmail).toBe("recipient@example.test");
    expect(providerMessage?.stableMessageId).toContain("@example.test");
    expect(harness.provider.send.mock.calls[0]?.[1]).toEqual({
      accessToken: "access-token",
    });
    expect(harness.attempts).toEqual([
      expect.objectContaining({ sequence: 1, status: "started" }),
      expect.objectContaining({ sequence: 2, status: "succeeded" }),
    ]);
  });

  it("defers without starting an attempt when an atomic rate bucket is blocked", async () => {
    const harness = createHarness("queued", { rateAllowed: false });
    await expect(
      harness.executor.execute({
        deliveryId: harness.current().id,
        ...scope,
      }),
    ).resolves.toEqual({
      outcome: "rate_limited",
      retryAfterMs: 5_000,
      retryable: true,
    });
    expect(harness.current().status).toBe("queued");
    expect(harness.provider.send).not.toHaveBeenCalled();
    expect(harness.attempts).toHaveLength(0);
  });

  it("records retryable provider errors as deferred attempts", async () => {
    const harness = createHarness("queued", {
      providerError: new ProviderError("Gmail unavailable.", {
        ambiguous: false,
        code: "GMAIL_PROVIDER_UNAVAILABLE",
        kind: "provider",
        retryAfterMs: 2_000,
        retryable: true,
      }),
    });
    await expect(
      harness.executor.execute({
        deliveryId: harness.current().id,
        ...scope,
      }),
    ).resolves.toEqual({
      outcome: "deferred",
      retryAfterMs: 2_000,
      retryable: true,
    });
    expect(harness.current()).toMatchObject({
      lastFailureCode: "GMAIL_PROVIDER_UNAVAILABLE",
      status: "deferred",
    });
    expect(harness.attempts.at(-1)).toMatchObject({
      retryable: true,
      status: "retryable_failure",
    });
  });

  it("fails before provider access when dispatch-time suppression is present", async () => {
    const harness = createHarness("queued", {
      suppressionError: new ApplicationError(
        "DELIVERY_RECIPIENT_SUPPRESSED",
        "The recipient is suppressed.",
        422,
      ),
    });
    await expect(
      harness.executor.execute({
        deliveryId: harness.current().id,
        ...scope,
      }),
    ).resolves.toEqual({
      outcome: "failed",
      retryAfterMs: null,
      retryable: false,
    });
    expect(harness.current()).toMatchObject({
      lastFailureCode: "DELIVERY_RECIPIENT_SUPPRESSED",
      status: "failed",
    });
    expect(harness.provider.send).not.toHaveBeenCalled();
  });

  it("marks stale in-flight sends ambiguous and never retries automatically", async () => {
    const harness = createHarness("sending");
    await expect(
      harness.executor.execute({
        deliveryId: harness.current().id,
        ...scope,
      }),
    ).resolves.toEqual({
      outcome: "deferred",
      retryAfterMs: null,
      retryable: false,
    });
    expect(harness.current()).toMatchObject({
      lastFailureCode: "PROVIDER_SEND_RECOVERY_AMBIGUOUS",
      status: "deferred",
    });
    expect(harness.attempts.at(-1)).toMatchObject({
      retryable: false,
      status: "ambiguous",
    });
    expect(harness.provider.send).not.toHaveBeenCalled();
  });

  it("skips terminal deliveries without provider or database work", async () => {
    const harness = createHarness("cancelled");
    await expect(
      harness.executor.execute({
        deliveryId: harness.current().id,
        ...scope,
      }),
    ).resolves.toEqual({
      outcome: "skipped",
      retryAfterMs: null,
      retryable: false,
    });
    expect(harness.provider.send).not.toHaveBeenCalled();
    expect(
      harness.deliveryRepositories.deliveries.updateProjection,
    ).not.toHaveBeenCalled();
  });
});
