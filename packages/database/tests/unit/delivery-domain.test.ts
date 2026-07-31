import { describe, expect, it } from "vitest";

import {
  deliveryAttemptSchema,
  deliveryListQuerySchema,
  deliverySchema,
  senderIdentitySchema,
} from "../../src/index.js";

const scope = {
  organizationId: crypto.randomUUID(),
  workspaceId: crypto.randomUUID(),
};

describe("delivery domain schemas", () => {
  it("parses a tenant-scoped delivery projection", () => {
    const now = new Date();
    expect(
      deliverySchema.parse({
        ...scope,
        attemptCount: 0,
        cancelledAt: null,
        contactId: crypto.randomUUID(),
        correlationId: crypto.randomUUID(),
        createdAt: now,
        createdByUserId: null,
        draftId: crypto.randomUUID(),
        draftVersionId: crypto.randomUUID(),
        id: crypto.randomUUID(),
        idempotencyKey: "draft-version:sender:scheduled-at",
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
        senderIdentityId: crypto.randomUUID(),
        status: "pending",
        updatedAt: now,
        version: 1,
      }),
    ).toMatchObject({ status: "pending", version: 1 });
  });

  it("normalizes sender email addresses and rejects invalid quotas", () => {
    const now = new Date();
    const valid = senderIdentitySchema.parse({
      ...scope,
      createdAt: now,
      createdByUserId: null,
      credentialKeyVersion: null,
      dailyQuota: 100,
      deletedAt: null,
      displayName: "Outreach",
      email: "Sender@Example.test",
      encryptedRefreshToken: null,
      hourlyQuota: 20,
      id: crypto.randomUUID(),
      normalizedEmail: "SENDER@EXAMPLE.TEST",
      oauthScopes: [],
      oauthSubject: null,
      provider: "gmail",
      refreshTokenAuthTag: null,
      refreshTokenIv: null,
      signature: null,
      status: "inactive",
      timezone: "UTC",
      updatedAt: now,
      version: 1,
    });
    expect(valid.normalizedEmail).toBe("sender@example.test");
    expect(
      senderIdentitySchema.safeParse({ ...valid, hourlyQuota: 0 }).success,
    ).toBe(false);
  });

  it("requires append-only attempt sequence and positive pagination", () => {
    const now = new Date();
    expect(
      deliveryAttemptSchema.safeParse({
        ...scope,
        attemptNumber: 1,
        createdAt: now,
        deliveryId: crypto.randomUUID(),
        failureCode: null,
        failureReason: null,
        finishedAt: null,
        id: crypto.randomUUID(),
        latencyMs: null,
        provider: "gmail",
        providerMessageId: null,
        providerResponse: null,
        providerThreadId: null,
        retryable: false,
        sequence: 0,
        startedAt: now,
        status: "started",
      }).success,
    ).toBe(false);
    expect(
      deliveryListQuerySchema.safeParse({ page: 0, pageSize: 25 }).success,
    ).toBe(false);
  });
});
