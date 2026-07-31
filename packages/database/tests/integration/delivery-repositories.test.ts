import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  createAiRepositories,
  createDeliveryRepositories,
  PrismaDeliveryUnitOfWork,
} from "../../src/index.js";
import {
  connectTestDatabase,
  databaseClient,
  disconnectTestDatabase,
  repositories,
  resetTestDatabase,
} from "./test-context.js";

const ai = createAiRepositories(databaseClient);
const delivery = createDeliveryRepositories(databaseClient);

const createTenant = async (slug: string) => {
  const organization = await repositories.organizations.create({
    name: slug,
    slug,
  });
  const workspace = await repositories.workspaces.create({
    isDefault: true,
    name: "Primary",
    organizationId: organization.id,
    slug: "primary",
  });
  return {
    organizationId: organization.id,
    workspaceId: workspace.id,
  };
};

const createApprovedDraft = async (
  scope: Awaited<ReturnType<typeof createTenant>>,
) => {
  const company = await databaseClient.company.create({
    data: {
      ...scope,
      name: "Delivery Company",
      normalizedName: "delivery company",
    },
  });
  const contact = await databaseClient.contact.create({
    data: {
      ...scope,
      companyId: company.id,
      email: "recipient@example.test",
      firstName: "Rae",
      fullName: "Rae Buyer",
      lastName: "Buyer",
      normalizedEmail: "recipient@example.test",
    },
  });
  const prompt = await ai.prompts.create({
    ...scope,
    active: true,
    description: "Approved strategy prompt",
    key: "delivery-strategy",
    name: "Delivery strategy",
  });
  const promptVersion = await ai.prompts.createVersion({
    ...scope,
    content: "---SYSTEM---\nSafe\n---USER---\n{{input}}",
    contentHash: "a".repeat(64),
    createdByUserId: null,
    metadata: {},
    outputSchema: { type: "object" },
    promptId: prompt.id,
    variables: [{ description: "Input", name: "input", required: true }],
    versionTag: "1.0.0",
  });
  const execution = await ai.executions.create({
    ...scope,
    agentName: "outreach-strategy",
    agentVersion: "1.0.0",
    approvalStatus: "approved",
    correlationId: crypto.randomUUID(),
    inputHash: "b".repeat(64),
    parentExecutionId: null,
    promptVersionId: promptVersion.id,
    requestedByUserId: null,
    rootExecutionId: null,
    timeoutMs: 45_000,
  });
  const strategy = await ai.artifacts.create({
    ...scope,
    agentName: "outreach-strategy",
    agentVersion: "1.0.0",
    artifactType: "outreach_strategy",
    cachedInputTokens: 0,
    companyId: company.id,
    completionTokens: 10,
    contactId: contact.id,
    estimatedCost: 0.001,
    executionId: execution.id,
    fallback: false,
    input: { companyId: company.id, contactId: contact.id },
    latencyMs: 10,
    model: "gpt-5.6-terra",
    output: { primaryObjective: "Start a conversation." },
    promptTokens: 20,
    promptVersionId: promptVersion.id,
    provider: "openai",
    reasoningTokens: 0,
    totalTokens: 30,
  });
  const draft = await databaseClient.emailDraft.create({
    data: {
      ...scope,
      companyId: company.id,
      contactId: contact.id,
      createdByUserId: null,
      status: "approved",
      strategyArtifactId: strategy.id,
    },
  });
  const version = await databaseClient.emailDraftVersion.create({
    data: {
      ...scope,
      cachedInputTokens: 0,
      completionTokens: 10,
      draftId: draft.id,
      estimatedCost: 0.001,
      promptTokens: 20,
      reasoningTokens: 0,
      selectedCtaRank: 1,
      selectedOpeningRank: 1,
      selectedSubjectRank: 1,
      totalLatencyMs: 10,
      totalTokens: 30,
      versionNumber: 1,
    },
  });
  return { contact, draft, version };
};

describe("delivery repositories", () => {
  beforeAll(connectTestDatabase);
  beforeEach(resetTestDatabase);
  afterAll(disconnectTestDatabase);

  it("persists tenant-isolated delivery state and immutable history", async () => {
    const scope = await createTenant("delivery-repositories");
    const other = await createTenant("delivery-repositories-other");
    const { contact, draft, version } = await createApprovedDraft(scope);
    const sender = await delivery.senderIdentities.create({
      ...scope,
      createdByUserId: null,
      dailyQuota: 100,
      displayName: "Sender",
      email: "sender@example.test",
      hourlyQuota: 20,
      normalizedEmail: "sender@example.test",
      provider: "gmail",
      signature: "Regards",
      timezone: "UTC",
    });
    const connectedSender = await delivery.senderIdentities.setCredentials(
      scope,
      sender.id,
      sender.version,
      {
        oauthScopes: ["https://www.googleapis.com/auth/gmail.send"],
        oauthSubject: "google-subject",
        refreshToken: {
          authTag: "a".repeat(24),
          ciphertext: "encrypted",
          iv: "b".repeat(24),
          keyVersion: 1,
        },
        status: "active",
      },
    );
    await delivery.compliance.upsert(
      {
        ...scope,
        companyName: "Outreach IQ",
        isEnabled: true,
        postalAddress: "1 Test Street",
        unsubscribeText: "Reply unsubscribe.",
      },
      null,
    );
    const suppression = await delivery.suppressions.createWorkspace({
      ...scope,
      emailHash: "c".repeat(64),
      normalizedEmail: "blocked@example.test",
      notes: null,
      reason: "manual",
      source: "test",
      sourceReference: null,
    });
    await expect(
      delivery.suppressions.findActiveWorkspace(other, suppression.emailHash),
    ).resolves.toBeNull();

    const unitOfWork = new PrismaDeliveryUnitOfWork(databaseClient);
    const created = await unitOfWork.execute(
      scope,
      async ({ delivery: transactionDelivery }) => {
        const aggregate = await transactionDelivery.deliveries.create({
          ...scope,
          contactId: contact.id,
          correlationId: crypto.randomUUID(),
          createdByUserId: null,
          draftId: draft.id,
          draftVersionId: version.id,
          id: crypto.randomUUID(),
          idempotencyKey: "delivery-idempotency-key",
          provider: "gmail",
          requestHash: "1".repeat(64),
          scheduledFor: new Date(),
          scheduleMode: "immediate",
          schedulePolicy: {},
          scheduleTimezone: "UTC",
          senderIdentityId: connectedSender.id,
        });
        await transactionDelivery.messages.create({
          ...scope,
          bodyHtml: "<p>Hello Rae</p>",
          bodyText: "Hello Rae",
          contentHash: "d".repeat(64),
          deliveryId: aggregate.id,
          recipientEmail: contact.email ?? "",
          recipientName: contact.fullName,
          stableMessageId: `<${aggregate.id}@outreach-iq.test>`,
          subject: "A quick question",
          unsubscribeTokenHash: "e".repeat(64),
          unsubscribeUrl: "https://app.example.test/unsubscribe/test",
        });
        await transactionDelivery.events.append({
          ...scope,
          actorUserId: null,
          deliveryId: aggregate.id,
          fromStatus: null,
          metadata: {},
          occurredAt: new Date(),
          reason: null,
          reasonCode: "planned",
          toStatus: "pending",
        });
        await transactionDelivery.outbox.create({
          ...scope,
          availableAt: aggregate.scheduledFor,
          deliveryId: aggregate.id,
          eventType: "delivery.enqueue.1",
          payload: { deliveryId: aggregate.id, schemaVersion: 1 },
        });
        return aggregate;
      },
      { isolationLevel: "Serializable" },
    );

    await expect(
      delivery.deliveries.findById(other, created.id),
    ).resolves.toBeNull();
    await expect(
      delivery.deliveries.findByIdempotencyKey(
        scope,
        "delivery-idempotency-key",
      ),
    ).resolves.toMatchObject({ id: created.id });
    await expect(
      delivery.messages.findByDeliveryId(scope, created.id),
    ).resolves.toMatchObject({ subject: "A quick question" });
    await expect(
      delivery.messages.findByUnsubscribeTokenHash("e".repeat(64)),
    ).resolves.toMatchObject({ deliveryId: created.id });
    await expect(delivery.events.list(scope, created.id)).resolves.toHaveLength(
      1,
    );
    await expect(
      delivery.deliveries.list(scope, { page: 1, pageSize: 25 }),
    ).resolves.toMatchObject({ total: 1 });
    await expect(delivery.senderIdentities.list(scope)).resolves.toHaveLength(
      1,
    );
    await expect(
      delivery.senderIdentities.findActiveByProviderEmail(
        "gmail",
        connectedSender.normalizedEmail,
      ),
    ).resolves.toMatchObject({ id: connectedSender.id });
    await expect(delivery.compliance.find(scope)).resolves.toMatchObject({
      companyName: "Outreach IQ",
    });
    await expect(
      delivery.suppressions.listWorkspace(scope),
    ).resolves.toHaveLength(1);

    const readyOutbox = await delivery.outbox.listReady(
      new Date(Date.now() + 1_000),
      10,
    );
    expect(readyOutbox).toHaveLength(1);
    const outbox = readyOutbox[0];
    expect(outbox).toBeDefined();
    if (outbox !== undefined) {
      await expect(delivery.outbox.findById(outbox.id)).resolves.toMatchObject({
        deliveryId: created.id,
      });
      await expect(
        delivery.outbox.updateStatus(outbox.id, "pending", "published", {
          attemptCount: 1,
          availableAt: outbox.availableAt,
          lastFailureReason: null,
          publishedAt: new Date(),
        }),
      ).resolves.toMatchObject({ status: "published" });
    }

    const webhook = await delivery.webhooks.create({
      ...scope,
      deliveryId: created.id,
      eventType: "delivered",
      occurredAt: new Date(),
      payload: { source: "test" },
      provider: "gmail",
      providerEventId: "provider-event-1",
      providerMessageId: "gmail-message",
    });
    await expect(
      delivery.webhooks.findByProviderEvent("gmail", "provider-event-1"),
    ).resolves.toMatchObject({ id: webhook.id });
    await expect(delivery.webhooks.list(scope, 10)).resolves.toHaveLength(1);
    await expect(
      delivery.webhooks.updateStatus(
        scope,
        webhook.id,
        "received",
        "processed",
        { failureReason: null, processedAt: new Date() },
      ),
    ).resolves.toMatchObject({ status: "processed" });

    const queued = await delivery.deliveries.updateProjection(
      scope,
      created.id,
      created.version,
      { status: "queued" },
    );
    expect(queued.status).toBe("queued");
    await expect(
      delivery.deliveries.updateProjection(scope, created.id, queued.version, {
        status: "delivered",
      }),
    ).rejects.toThrow(/invalid delivery status transition/i);

    const startedAt = new Date();
    const started = await delivery.attempts.append({
      ...scope,
      attemptNumber: 1,
      deliveryId: created.id,
      failureCode: null,
      failureReason: null,
      finishedAt: null,
      latencyMs: null,
      provider: "gmail",
      providerMessageId: null,
      providerResponse: null,
      providerThreadId: null,
      retryable: false,
      sequence: 1,
      startedAt,
      status: "started",
    });
    await delivery.attempts.append({
      ...scope,
      attemptNumber: 1,
      deliveryId: created.id,
      failureCode: null,
      failureReason: null,
      finishedAt: new Date(),
      latencyMs: 15,
      provider: "gmail",
      providerMessageId: "gmail-message",
      providerResponse: { id: "gmail-message" },
      providerThreadId: "gmail-thread",
      retryable: false,
      sequence: 2,
      startedAt,
      status: "succeeded",
    });
    await expect(
      delivery.attempts.list(scope, created.id),
    ).resolves.toHaveLength(2);
    await expect(
      databaseClient.deliveryAttempt.update({
        data: { failureReason: "mutated" },
        where: { id: started.id },
      }),
    ).rejects.toThrow(/immutable/i);
    const message = await delivery.messages.findByDeliveryId(scope, created.id);
    await expect(
      databaseClient.deliveryMessage.update({
        data: { subject: "mutated" },
        where: { id: message?.id ?? "" },
      }),
    ).rejects.toThrow(/immutable/i);
  });

  it("consumes OAuth state once and rolls back delivery transactions", async () => {
    const scope = await createTenant("delivery-oauth");
    const user = await repositories.users.create({
      email: "owner@example.test",
      name: "Owner",
    });
    const sender = await delivery.senderIdentities.create({
      ...scope,
      createdByUserId: user.id,
      dailyQuota: 100,
      displayName: "OAuth sender",
      email: "oauth-sender@example.test",
      hourlyQuota: 20,
      normalizedEmail: "oauth-sender@example.test",
      provider: "gmail",
      signature: null,
      timezone: "UTC",
    });
    const oauthState = await delivery.oauthStates.create({
      ...scope,
      codeVerifier: {
        authTag: "a".repeat(24),
        ciphertext: "encrypted-verifier",
        iv: "b".repeat(24),
        keyVersion: 1,
      },
      expiresAt: new Date(Date.now() + 60_000),
      redirectUri:
        "http://localhost:4000/api/v1/sender-identities/gmail/oauth/callback",
      returnPath: "/sender-identities",
      senderIdentityId: sender.id,
      stateHash: "f".repeat(64),
      userId: user.id,
    });
    await expect(
      delivery.oauthStates.consume(oauthState.stateHash, new Date()),
    ).resolves.toMatchObject({ id: oauthState.id });
    await expect(
      delivery.oauthStates.consume(oauthState.stateHash, new Date()),
    ).resolves.toBeNull();

    const unitOfWork = new PrismaDeliveryUnitOfWork(databaseClient);
    await expect(
      unitOfWork.execute(scope, async ({ delivery: transactionDelivery }) => {
        await transactionDelivery.compliance.upsert(
          {
            ...scope,
            companyName: "Rollback",
            isEnabled: true,
            postalAddress: "Rollback",
            unsubscribeText: "Unsubscribe",
          },
          null,
        );
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    await expect(delivery.compliance.find(scope)).resolves.toBeNull();
  });
});
