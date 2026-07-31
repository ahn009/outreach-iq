import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type {
  AiTenantScope,
  DeliveryComplianceProfile,
  EmailProvider,
  SenderIdentity,
} from "../../domain/index.js";
import { RecordNotFoundError } from "../../errors/record-not-found.js";
import type {
  CreateSenderIdentityInput,
  DeliveryComplianceRepository,
  SenderIdentityCredentialInput,
  SenderIdentityRepository,
  UpdateSenderIdentityInput,
  UpsertDeliveryComplianceProfileInput,
} from "../delivery-contracts.js";
import { assertVersionedWrite } from "./repository-helpers.js";
import { toComplianceProfile, toSenderIdentity } from "./delivery-mappers.js";

type DatabaseClient = Prisma.TransactionClient | PrismaClient;

export class PrismaSenderIdentityRepository implements SenderIdentityRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async create(
    input: CreateSenderIdentityInput,
  ): Promise<SenderIdentity> {
    return toSenderIdentity(
      await this.client.senderIdentity.create({
        data: { ...input, status: "inactive" },
      }),
    );
  }

  public async findById(
    scope: AiTenantScope,
    id: string,
  ): Promise<SenderIdentity | null> {
    const record = await this.client.senderIdentity.findFirst({
      where: { ...scope, deletedAt: null, id },
    });
    return record === null ? null : toSenderIdentity(record);
  }

  public async findActiveByProviderEmail(
    provider: EmailProvider,
    normalizedEmail: string,
  ): Promise<SenderIdentity | null> {
    const record = await this.client.senderIdentity.findFirst({
      where: {
        deletedAt: null,
        normalizedEmail,
        oauthSubject: { not: null },
        provider,
        status: "active",
      },
    });
    return record === null ? null : toSenderIdentity(record);
  }

  public async list(scope: AiTenantScope): Promise<readonly SenderIdentity[]> {
    const records = await this.client.senderIdentity.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      where: { ...scope, deletedAt: null },
    });
    return records.map(toSenderIdentity);
  }

  public async setCredentials(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    input: SenderIdentityCredentialInput,
  ): Promise<SenderIdentity> {
    const result = await this.client.senderIdentity.updateMany({
      data: {
        credentialKeyVersion: input.refreshToken.keyVersion,
        encryptedRefreshToken: input.refreshToken.ciphertext,
        oauthScopes: [...input.oauthScopes],
        oauthSubject: input.oauthSubject,
        refreshTokenAuthTag: input.refreshToken.authTag,
        refreshTokenIv: input.refreshToken.iv,
        status: input.status,
        version: { increment: 1 },
      },
      where: { ...scope, deletedAt: null, id, version: expectedVersion },
    });
    assertVersionedWrite(result.count, "SenderIdentity", id);
    return this.requireById(scope, id);
  }

  public async softDelete(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    deletedAt: Date,
  ): Promise<SenderIdentity> {
    const result = await this.client.senderIdentity.updateMany({
      data: {
        deletedAt,
        status: "inactive",
        version: { increment: 1 },
      },
      where: { ...scope, deletedAt: null, id, version: expectedVersion },
    });
    assertVersionedWrite(result.count, "SenderIdentity", id);
    const record = await this.client.senderIdentity.findFirst({
      where: { ...scope, id },
    });
    if (record === null) {
      throw new RecordNotFoundError("SenderIdentity", id);
    }
    return toSenderIdentity(record);
  }

  public async update(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    input: UpdateSenderIdentityInput,
  ): Promise<SenderIdentity> {
    const result = await this.client.senderIdentity.updateMany({
      data: { ...input, version: { increment: 1 } },
      where: { ...scope, deletedAt: null, id, version: expectedVersion },
    });
    assertVersionedWrite(result.count, "SenderIdentity", id);
    return this.requireById(scope, id);
  }

  private async requireById(
    scope: AiTenantScope,
    id: string,
  ): Promise<SenderIdentity> {
    const record = await this.findById(scope, id);
    if (record === null) {
      throw new RecordNotFoundError("SenderIdentity", id);
    }
    return record;
  }
}

export class PrismaDeliveryComplianceRepository implements DeliveryComplianceRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async find(
    scope: AiTenantScope,
  ): Promise<DeliveryComplianceProfile | null> {
    const record = await this.client.deliveryComplianceProfile.findUnique({
      where: {
        organizationId_workspaceId: scope,
      },
    });
    return record === null ? null : toComplianceProfile(record);
  }

  public async upsert(
    input: UpsertDeliveryComplianceProfileInput,
    expectedVersion: number | null,
  ): Promise<DeliveryComplianceProfile> {
    if (expectedVersion === null) {
      return toComplianceProfile(
        await this.client.deliveryComplianceProfile.create({ data: input }),
      );
    }
    const result = await this.client.deliveryComplianceProfile.updateMany({
      data: {
        companyName: input.companyName,
        isEnabled: input.isEnabled,
        postalAddress: input.postalAddress,
        unsubscribeText: input.unsubscribeText,
        version: { increment: 1 },
      },
      where: {
        organizationId: input.organizationId,
        version: expectedVersion,
        workspaceId: input.workspaceId,
      },
    });
    assertVersionedWrite(
      result.count,
      "DeliveryComplianceProfile",
      `${input.organizationId}:${input.workspaceId}`,
    );
    const profile = await this.find(input);
    if (profile === null) {
      throw new RecordNotFoundError(
        "DeliveryComplianceProfile",
        `${input.organizationId}:${input.workspaceId}`,
      );
    }
    return profile;
  }
}
