import { deliverySchema, senderIdentitySchema } from "@outreach-iq/database";
import { describe, expect, it, vi } from "vitest";

import type { AuthenticatedRequestContext } from "../src/modules/authentication/authentication.types.js";
import {
  ComplianceValidator,
  type DeliveryComplianceInput,
} from "../src/modules/delivery/compliance-validator.js";
import type { DeliveryAuditService } from "../src/modules/delivery/delivery-audit.service.js";
import type { DeliveryScheduler } from "../src/modules/delivery/delivery-scheduler.js";
import { DeliveryService } from "../src/modules/delivery/delivery.service.js";
import { DeliverySettingsService } from "../src/modules/delivery/delivery-settings.service.js";
import { DeliveryStateMachine } from "../src/modules/delivery/delivery-state-machine.js";
import { RecipientHasher } from "../src/modules/delivery/recipient-hasher.js";
import type { SuppressionService } from "../src/modules/delivery/suppression.service.js";
import { DeliveryWebhookService } from "../src/modules/delivery/webhook.service.js";
import type { GmailWebhookAdapter } from "../src/modules/delivery/providers/gmail/gmail-webhook.adapter.js";

const id = (): string => crypto.randomUUID();
const now = new Date("2026-07-31T08:00:00.000Z");
const organizationId = id();
const workspaceId = id();
const userId = id();
const requestMetadata = {
  correlationId: id(),
  ipAddress: "127.0.0.1",
  requestId: id(),
  userAgent: "vitest",
};
const context = {
  correlationId: requestMetadata.correlationId,
  membership: { id: id() },
  organization: { id: organizationId },
  requestId: requestMetadata.requestId,
  role: { permissions: ["deliveries.send"] },
  session: { expiresAt: now.toISOString(), id: id() },
  user: { id: userId },
  workspace: { id: workspaceId },
} as unknown as AuthenticatedRequestContext;
const scope = { organizationId, workspaceId };

const sender = senderIdentitySchema.parse({
  ...scope,
  createdAt: now,
  createdByUserId: userId,
  credentialKeyVersion: 1,
  dailyQuota: 100,
  deletedAt: null,
  displayName: "Sender",
  email: "sender@example.test",
  encryptedRefreshToken: "encrypted",
  hourlyQuota: 20,
  id: id(),
  normalizedEmail: "sender@example.test",
  oauthScopes: ["https://www.googleapis.com/auth/gmail.send"],
  oauthSubject: "google-subject",
  provider: "gmail",
  refreshTokenAuthTag: "a".repeat(24),
  refreshTokenIv: "b".repeat(24),
  signature: "Regards",
  status: "active",
  timezone: "UTC",
  updatedAt: now,
  version: 1,
});

const createDelivery = (status = "pending") =>
  deliverySchema.parse({
    ...scope,
    attemptCount: 0,
    cancelledAt: null,
    contactId: id(),
    correlationId: requestMetadata.correlationId,
    createdAt: now,
    createdByUserId: userId,
    draftId: id(),
    draftVersionId: id(),
    id: id(),
    idempotencyKey: "delivery-request-1",
    lastFailureCode: null,
    lastFailureReason: null,
    provider: "gmail",
    providerMessageId: null,
    providerThreadId: null,
    requestHash: "1".repeat(64),
    scheduledFor: now,
    scheduleMode: "immediate",
    schedulePolicy: {},
    scheduleTimezone: "UTC",
    senderIdentityId: sender.id,
    status,
    updatedAt: now,
    version: 1,
  });

describe("delivery planning and cancellation service", () => {
  it("persists the approved plan, immutable message, event, and outbox atomically", async () => {
    const aggregate = createDelivery();
    const draft = {
      contactId: aggregate.contactId,
      currentVersionNumber: 1,
      id: aggregate.draftId,
      status: "approved",
    };
    const version = { id: aggregate.draftVersionId, versionNumber: 1 };
    const contact = {
      deletedAt: null,
      email: "recipient@example.test",
      fullName: "Recipient",
      id: aggregate.contactId,
      normalizedEmail: "recipient@example.test",
      status: "active",
    };
    const complianceProfile = {
      companyName: "Outreach IQ",
      isEnabled: true,
      postalAddress: "1 Test Street",
      unsubscribeText: "You may unsubscribe.",
    };
    const transactionDelivery = {
      compliance: { find: vi.fn().mockResolvedValue(complianceProfile) },
      deliveries: {
        create: vi.fn().mockResolvedValue(aggregate),
        findByIdempotencyKey: vi.fn().mockResolvedValue(null),
      },
      events: { append: vi.fn().mockResolvedValue({}) },
      messages: { create: vi.fn().mockResolvedValue({}) },
      outbox: { create: vi.fn().mockResolvedValue({}) },
      senderIdentities: { findById: vi.fn().mockResolvedValue(sender) },
      suppressions: {},
    };
    const transactionRepositories = {
      ai: {
        artifacts: { findByIds: vi.fn().mockResolvedValue([{ id: id() }]) },
      },
      delivery: transactionDelivery,
      emailDrafts: {
        drafts: { findById: vi.fn().mockResolvedValue(draft) },
        versions: {
          findByNumber: vi.fn().mockResolvedValue(version),
          listArtifacts: vi.fn().mockResolvedValue([{ artifactId: id() }]),
        },
      },
      leads: { contacts: { findById: vi.fn().mockResolvedValue(contact) } },
    };
    const repositories = {
      deliveries: {
        findByIdempotencyKey: vi.fn().mockResolvedValue(null),
      },
    };
    const unitOfWork = {
      execute: vi.fn(
        (_scope: unknown, work: (repositories: unknown) => Promise<unknown>) =>
          work(transactionRepositories),
      ),
    };
    const scheduler = {
      resolve: vi.fn().mockReturnValue({
        mode: "immediate",
        policy: { randomDelaySeconds: 0 },
        scheduledFor: now,
        timezone: "UTC",
      }),
    };
    const compliance = {
      validate: vi.fn().mockReturnValue({
        profile: complianceProfile,
        recipientEmail: contact.normalizedEmail,
        sender,
      }),
    };
    const suppressions = {
      assertAllowed: vi.fn().mockResolvedValue(undefined),
    };
    const planner = {
      resolveApprovedContent: vi.fn().mockReturnValue({
        body: "Hello Recipient",
        subject: "A quick question",
      }),
    };
    const messageBuilder = {
      build: vi.fn().mockReturnValue({
        bodyHtml: "<p>Hello Recipient</p>",
        bodyText: "Hello Recipient",
        contentHash: "a".repeat(64),
        recipientEmail: contact.normalizedEmail,
        recipientName: contact.fullName,
        stableMessageId: `<${aggregate.id}@example.test>`,
        subject: "A quick question",
        unsubscribeUrl: "https://api.example.test/unsubscribe/token",
      }),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new DeliveryService(
      repositories as never,
      unitOfWork as never,
      scheduler as unknown as DeliveryScheduler,
      compliance,
      suppressions as unknown as SuppressionService,
      planner,
      messageBuilder,
      new DeliveryStateMachine(),
      new RecipientHasher("x".repeat(32)),
      audit as unknown as DeliveryAuditService,
      "https://api.example.test/api/v1",
      () => now,
    );

    await expect(
      service.plan(
        {
          draftId: aggregate.draftId,
          idempotencyKey: aggregate.idempotencyKey,
          mode: "immediate",
          senderIdentityId: sender.id,
          timezone: "UTC",
        },
        context as never,
        requestMetadata,
      ),
    ).resolves.toEqual(aggregate);
    expect(transactionDelivery.deliveries.create).toHaveBeenCalledOnce();
    expect(transactionDelivery.messages.create).toHaveBeenCalledOnce();
    const messageInput: unknown =
      transactionDelivery.messages.create.mock.calls[0]?.[0];
    expect(messageInput).toMatchObject({ deliveryId: aggregate.id });
    if (
      typeof messageInput !== "object" ||
      messageInput === null ||
      !("unsubscribeTokenHash" in messageInput) ||
      typeof messageInput.unsubscribeTokenHash !== "string"
    ) {
      throw new Error("Expected a typed immutable delivery message input.");
    }
    expect(messageInput.unsubscribeTokenHash).toMatch(/^[0-9a-f]{64}$/u);
    expect(transactionDelivery.events.append).toHaveBeenCalledOnce();
    expect(transactionDelivery.outbox.create).toHaveBeenCalledOnce();
    const outboxInput: unknown =
      transactionDelivery.outbox.create.mock.calls[0]?.[0];
    expect(outboxInput).toMatchObject({
      eventType: "delivery.enqueue.1",
      payload: { deliveryId: aggregate.id },
    });
    expect(audit.record).toHaveBeenCalledOnce();
  });

  it("returns matching idempotent replays and rejects conflicting reuse", async () => {
    const aggregate = createDelivery();
    const input = {
      draftId: aggregate.draftId,
      idempotencyKey: aggregate.idempotencyKey,
      mode: "immediate" as const,
      senderIdentityId: aggregate.senderIdentityId,
      timezone: "UTC",
    };
    const createService = (requestHash: string) =>
      new DeliveryService(
        {
          deliveries: {
            findByIdempotencyKey: vi
              .fn()
              .mockResolvedValue({ ...aggregate, requestHash }),
          },
        } as never,
        { execute: vi.fn() } as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        new DeliveryStateMachine(),
        new RecipientHasher("x".repeat(32)),
        {} as never,
        "https://api.example.test/api/v1",
      );
    const hashService = createService(aggregate.requestHash);
    await expect(
      hashService.plan(input, context as never, requestMetadata),
    ).rejects.toMatchObject({ code: "DELIVERY_IDEMPOTENCY_CONFLICT" });

    const cryptoHash = await import("node:crypto").then(({ createHash }) =>
      createHash("sha256")
        .update(
          JSON.stringify({
            businessHours: null,
            draftId: input.draftId,
            mode: input.mode,
            randomDelay: null,
            requestedFor: null,
            senderIdentityId: input.senderIdentityId,
            timezone: input.timezone,
          }),
          "utf8",
        )
        .digest("hex"),
    );
    await expect(
      createService(cryptoHash).plan(input, context as never, requestMetadata),
    ).resolves.toMatchObject({ id: aggregate.id });
  });

  it("cancels with optimistic concurrency and appends a cancel outbox event", async () => {
    const aggregate = createDelivery("queued");
    const cancelled = {
      ...aggregate,
      cancelledAt: now,
      status: "cancelled",
      version: 2,
    };
    const transactionDelivery = {
      deliveries: {
        findById: vi.fn().mockResolvedValue(aggregate),
        updateProjection: vi.fn().mockResolvedValue(cancelled),
      },
      events: { append: vi.fn().mockResolvedValue({}) },
      outbox: { create: vi.fn().mockResolvedValue({}) },
    };
    const service = new DeliveryService(
      { deliveries: {} } as never,
      {
        execute: vi.fn(
          (
            _scope: unknown,
            work: (repositories: unknown) => Promise<unknown>,
          ) => work({ delivery: transactionDelivery }),
        ),
      } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      new DeliveryStateMachine(),
      new RecipientHasher("x".repeat(32)),
      { record: vi.fn().mockResolvedValue(undefined) } as never,
      "https://api.example.test/api/v1",
      () => now,
    );
    await expect(
      service.cancel(
        aggregate.id,
        aggregate.version,
        context as never,
        requestMetadata,
      ),
    ).resolves.toEqual(cancelled);
    expect(transactionDelivery.events.append).toHaveBeenCalledWith(
      expect.objectContaining({
        fromStatus: "queued",
        toStatus: "cancelled",
      }),
    );
    expect(transactionDelivery.outbox.create).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "delivery.cancel.2",
      }),
    );
  });

  it("returns tenant-scoped pages and hydrated delivery detail", async () => {
    const aggregate = createDelivery();
    const repositories = {
      attempts: { list: vi.fn().mockResolvedValue([{ id: id() }]) },
      deliveries: {
        findById: vi
          .fn()
          .mockResolvedValueOnce(aggregate)
          .mockResolvedValueOnce(null),
        list: vi.fn().mockResolvedValue({
          items: [aggregate],
          page: 1,
          pageSize: 25,
          total: 1,
          totalPages: 1,
        }),
      },
      events: { list: vi.fn().mockResolvedValue([{ id: id() }]) },
      messages: {
        findByDeliveryId: vi.fn().mockResolvedValue({ id: id() }),
      },
    };
    const service = new DeliveryService(
      repositories as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      new DeliveryStateMachine(),
      new RecipientHasher("x".repeat(32)),
      {} as never,
      "https://api.example.test/api/v1",
    );
    await expect(
      service.list({ page: 1, pageSize: 25 }, context as never),
    ).resolves.toMatchObject({ total: 1 });
    const detail = await service.findById(aggregate.id, context);
    expect(detail?.id).toBe(aggregate.id);
    expect(detail?.attempts).toHaveLength(1);
    expect(detail?.events).toHaveLength(1);
    expect(detail?.message).not.toBeNull();
    await expect(
      service.findById(crypto.randomUUID(), context),
    ).resolves.toBeNull();
  });
});

describe("delivery compliance and settings", () => {
  it("denies invalid draft, recipient, sender, and compliance states", () => {
    const validator = new ComplianceValidator();
    const validate = (input: unknown) =>
      validator.validate(input as DeliveryComplianceInput);
    const base = {
      contact: {
        deletedAt: null,
        email: "recipient@example.test",
        id: id(),
        normalizedEmail: "recipient@example.test",
        status: "active",
      },
      draft: {
        contactId: "",
        currentVersionNumber: 1,
        status: "approved",
      },
      draftVersion: { versionNumber: 1 },
      profile: { isEnabled: true },
      sender,
    };
    base.draft.contactId = base.contact.id;
    expect(() =>
      validate({
        ...base,
        draft: { ...base.draft, status: "in_review" },
      }),
    ).toThrow(/approved/i);
    expect(() =>
      validate({
        ...base,
        contact: { ...base.contact, email: null, normalizedEmail: null },
      }),
    ).toThrow(/active/i);
    expect(() =>
      validate({
        ...base,
        draft: { ...base.draft, contactId: id() },
      }),
    ).toThrow(/does not belong/i);
    expect(() => validate({ ...base, sender: null })).toThrow(
      /authorized sender/i,
    );
    expect(() => validate({ ...base, profile: null })).toThrow(
      /compliance profile/i,
    );
    expect(validate(base)).toMatchObject({
      recipientEmail: "recipient@example.test",
      sender: { id: sender.id },
    });
  });

  it("manages redacted sender, compliance, suppression, and webhook settings", async () => {
    const updatedSender = { ...sender, displayName: "Updated", version: 2 };
    const repositories = {
      compliance: {
        find: vi.fn().mockResolvedValue(null),
        upsert: vi.fn().mockResolvedValue({ id: id(), version: 1 }),
      },
      senderIdentities: {
        create: vi.fn().mockResolvedValue(sender),
        list: vi.fn().mockResolvedValue([sender]),
        softDelete: vi.fn().mockResolvedValue(sender),
        update: vi.fn().mockResolvedValue(updatedSender),
      },
      suppressions: {
        deactivateWorkspace: vi.fn().mockResolvedValue({}),
        listWorkspace: vi.fn().mockResolvedValue([]),
      },
      webhooks: { list: vi.fn().mockResolvedValue([]) },
    };
    const suppressions = {
      add: vi.fn().mockResolvedValue({
        createdAt: now,
        emailHash: "a".repeat(64),
        id: id(),
        isActive: true,
        normalizedEmail: "blocked@example.test",
        notes: null,
        reason: "manual",
        source: "manual",
        sourceReference: null,
        updatedAt: now,
        version: 1,
      }),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new DeliverySettingsService(
      repositories as never,
      suppressions as unknown as SuppressionService,
      new RecipientHasher("x".repeat(32)),
      audit as unknown as DeliveryAuditService,
    );
    await expect(
      service.createSender(
        {
          dailyQuota: 100,
          displayName: "Sender",
          email: "SENDER@example.test",
          hourlyQuota: 20,
          provider: "gmail",
          signature: null,
          timezone: "UTC",
        },
        context as never,
        requestMetadata,
      ),
    ).resolves.toMatchObject({
      connected: true,
      email: "sender@example.test",
    });
    await expect(service.listSenders(context as never)).resolves.toHaveLength(
      1,
    );
    await expect(
      service.updateSender(
        sender.id,
        1,
        { displayName: "Updated", timezone: "UTC" },
        context as never,
        requestMetadata,
      ),
    ).resolves.toMatchObject({ displayName: "Updated" });
    await expect(
      service.deleteSender(sender.id, 2, context as never, requestMetadata),
    ).resolves.toBeUndefined();
    await expect(service.getCompliance(context as never)).resolves.toBeNull();
    await expect(
      service.upsertCompliance(
        {
          companyName: "Example",
          expectedVersion: null,
          isEnabled: true,
          postalAddress: "1 Test Street",
          unsubscribeText: "Unsubscribe.",
        },
        context as never,
        requestMetadata,
      ),
    ).resolves.toMatchObject({ version: 1 });
    await expect(
      service.addSuppression(
        {
          email: "blocked@example.test",
          notes: null,
          reason: "manual",
        },
        context as never,
        requestMetadata,
      ),
    ).resolves.not.toHaveProperty("emailHash");
    await expect(service.listSuppressions(context as never)).resolves.toEqual(
      [],
    );
    await expect(
      service.listWebhookEvents(25, context as never),
    ).resolves.toEqual([]);
    await expect(
      service.removeSuppression(id(), 1, context as never, requestMetadata),
    ).resolves.toBeUndefined();
    expect(audit.record).toHaveBeenCalledTimes(6);
    await expect(
      service.createSender(
        {
          dailyQuota: 100,
          displayName: "Sender",
          email: "sender@example.test",
          hourlyQuota: 20,
          provider: "gmail",
          signature: null,
          timezone: "Not/AZone",
        },
        context as never,
        requestMetadata,
      ),
    ).rejects.toMatchObject({ code: "SENDER_TIMEZONE_INVALID" });
  });
});

describe("delivery webhook service", () => {
  it("persists and publishes a verified provider event once", async () => {
    const event = {
      eventId: "provider-event",
      eventType: "mailbox_history",
      occurredAt: now,
      provider: "gmail",
      providerMessageId: null,
      safePayload: { emailAddress: sender.normalizedEmail },
    };
    const persisted = {
      ...scope,
      id: id(),
      status: "received",
    };
    const repositories = {
      senderIdentities: {
        findActiveByProviderEmail: vi.fn().mockResolvedValue(sender),
      },
      webhooks: {
        create: vi.fn().mockResolvedValue(persisted),
        findByProviderEvent: vi.fn().mockResolvedValue(null),
      },
    };
    const publisher = { publishWebhook: vi.fn().mockResolvedValue(undefined) };
    const service = new DeliveryWebhookService(
      repositories as never,
      {
        verifyAndNormalize: vi.fn().mockResolvedValue(event),
      } as unknown as GmailWebhookAdapter,
      publisher,
    );
    await expect(
      service.receiveGmail({
        authorizationHeader: "Bearer token",
        body: {},
        correlationId: requestMetadata.correlationId,
      }),
    ).resolves.toEqual({ accepted: true, persisted: true });
    expect(repositories.webhooks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId,
        providerEventId: event.eventId,
        workspaceId,
      }),
    );
    expect(publisher.publishWebhook).toHaveBeenCalledWith(
      persisted,
      requestMetadata.correlationId,
    );
  });

  it("acknowledges notifications without a known sender", async () => {
    const service = new DeliveryWebhookService(
      {
        senderIdentities: {
          findActiveByProviderEmail: vi.fn().mockResolvedValue(null),
        },
      } as never,
      {
        verifyAndNormalize: vi.fn().mockResolvedValue({
          eventId: "event",
          eventType: "mailbox_history",
          occurredAt: now,
          provider: "gmail",
          providerMessageId: null,
          safePayload: { emailAddress: "unknown@example.test" },
        }),
      } as unknown as GmailWebhookAdapter,
      { publishWebhook: vi.fn() },
    );
    await expect(
      service.receiveGmail({
        authorizationHeader: "Bearer token",
        body: {},
        correlationId: id(),
      }),
    ).resolves.toEqual({ accepted: true, persisted: false });
  });
});
