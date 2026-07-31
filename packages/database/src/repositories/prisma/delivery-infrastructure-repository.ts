import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type {
  AiTenantScope,
  DeliveryOAuthState,
  DeliveryOutboxEvent,
  DeliveryOutboxStatus,
  DeliveryWebhookEvent,
  DeliveryWebhookStatus,
  EmailProvider,
} from "../../domain/index.js";
import { RecordNotFoundError } from "../../errors/record-not-found.js";
import type {
  CreateDeliveryOAuthStateInput,
  CreateDeliveryOutboxInput,
  CreateDeliveryWebhookEventInput,
  DeliveryOAuthStateRepository,
  DeliveryOutboxRepository,
  DeliveryWebhookRepository,
} from "../delivery-contracts.js";
import {
  toDeliveryOAuthState,
  toDeliveryOutboxEvent,
  toDeliveryWebhookEvent,
} from "./delivery-mappers.js";
import { assertVersionedWrite, toPrismaJson } from "./repository-helpers.js";

type DatabaseClient = Prisma.TransactionClient | PrismaClient;

export class PrismaDeliveryOutboxRepository implements DeliveryOutboxRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async create(
    input: CreateDeliveryOutboxInput,
  ): Promise<DeliveryOutboxEvent> {
    return toDeliveryOutboxEvent(
      await this.client.deliveryOutboxEvent.create({
        data: { ...input, payload: toPrismaJson(input.payload) },
      }),
    );
  }

  public async findById(id: string): Promise<DeliveryOutboxEvent | null> {
    const record = await this.client.deliveryOutboxEvent.findUnique({
      where: { id },
    });
    return record === null ? null : toDeliveryOutboxEvent(record);
  }

  public async listReady(
    now: Date,
    limit: number,
  ): Promise<readonly DeliveryOutboxEvent[]> {
    const records = await this.client.deliveryOutboxEvent.findMany({
      orderBy: [{ availableAt: "asc" }, { createdAt: "asc" }],
      take: limit,
      where: {
        availableAt: { lte: now },
        status: { in: ["pending", "failed"] },
      },
    });
    return records.map(toDeliveryOutboxEvent);
  }

  public async updateStatus(
    id: string,
    expectedStatus: DeliveryOutboxStatus,
    status: DeliveryOutboxStatus,
    input: {
      readonly attemptCount: number;
      readonly availableAt: Date;
      readonly lastFailureReason: string | null;
      readonly publishedAt: Date | null;
    },
  ): Promise<DeliveryOutboxEvent | null> {
    const result = await this.client.deliveryOutboxEvent.updateMany({
      data: { ...input, status },
      where: { id, status: expectedStatus },
    });
    if (result.count === 0) {
      return null;
    }
    return this.findById(id);
  }
}

export class PrismaDeliveryWebhookRepository implements DeliveryWebhookRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async create(
    input: CreateDeliveryWebhookEventInput,
  ): Promise<DeliveryWebhookEvent> {
    return toDeliveryWebhookEvent(
      await this.client.deliveryWebhookEvent.create({
        data: { ...input, payload: toPrismaJson(input.payload) },
      }),
    );
  }

  public async findByProviderEvent(
    provider: EmailProvider,
    providerEventId: string,
  ): Promise<DeliveryWebhookEvent | null> {
    const record = await this.client.deliveryWebhookEvent.findUnique({
      where: {
        provider_providerEventId: { provider, providerEventId },
      },
    });
    return record === null ? null : toDeliveryWebhookEvent(record);
  }

  public async findById(
    scope: AiTenantScope,
    id: string,
  ): Promise<DeliveryWebhookEvent | null> {
    const record = await this.client.deliveryWebhookEvent.findFirst({
      where: { ...scope, id },
    });
    return record === null ? null : toDeliveryWebhookEvent(record);
  }

  public async list(
    scope: AiTenantScope,
    limit: number,
  ): Promise<readonly DeliveryWebhookEvent[]> {
    const records = await this.client.deliveryWebhookEvent.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
      where: scope,
    });
    return records.map(toDeliveryWebhookEvent);
  }

  public async updateStatus(
    scope: AiTenantScope,
    id: string,
    expectedStatus: DeliveryWebhookStatus,
    status: DeliveryWebhookStatus,
    input: {
      readonly failureReason: string | null;
      readonly processedAt: Date | null;
    },
  ): Promise<DeliveryWebhookEvent> {
    const result = await this.client.deliveryWebhookEvent.updateMany({
      data: { ...input, status },
      where: { ...scope, id, status: expectedStatus },
    });
    assertVersionedWrite(result.count, "DeliveryWebhookEvent", id);
    const record = await this.client.deliveryWebhookEvent.findFirst({
      where: { ...scope, id },
    });
    if (record === null) {
      throw new RecordNotFoundError("DeliveryWebhookEvent", id);
    }
    return toDeliveryWebhookEvent(record);
  }
}

export class PrismaDeliveryOAuthStateRepository implements DeliveryOAuthStateRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async create(
    input: CreateDeliveryOAuthStateInput,
  ): Promise<DeliveryOAuthState> {
    return toDeliveryOAuthState(
      await this.client.deliveryOAuthState.create({
        data: {
          codeVerifierAuthTag: input.codeVerifier.authTag,
          codeVerifierIv: input.codeVerifier.iv,
          credentialKeyVersion: input.codeVerifier.keyVersion,
          encryptedCodeVerifier: input.codeVerifier.ciphertext,
          expiresAt: input.expiresAt,
          organizationId: input.organizationId,
          redirectUri: input.redirectUri,
          returnPath: input.returnPath,
          senderIdentityId: input.senderIdentityId,
          stateHash: input.stateHash,
          userId: input.userId,
          workspaceId: input.workspaceId,
        },
      }),
    );
  }

  public async consume(
    stateHash: string,
    now: Date,
  ): Promise<DeliveryOAuthState | null> {
    const result = await this.client.deliveryOAuthState.updateMany({
      data: { consumedAt: now },
      where: {
        consumedAt: null,
        expiresAt: { gt: now },
        stateHash,
      },
    });
    if (result.count === 0) {
      return null;
    }
    const record = await this.client.deliveryOAuthState.findUnique({
      where: { stateHash },
    });
    return record === null ? null : toDeliveryOAuthState(record);
  }
}
