import type {
  Delivery as PrismaDelivery,
  PrismaClient,
} from "../../generated/prisma/client.js";
import { Prisma } from "../../generated/prisma/client.js";
import type {
  AiTenantScope,
  Delivery,
  DeliveryAttempt,
  DeliveryEvent,
  DeliveryListQuery,
  DeliveryMessage,
  EmailProvider,
  Page,
} from "../../domain/index.js";
import { RecordNotFoundError } from "../../errors/record-not-found.js";
import type {
  AppendDeliveryAttemptInput,
  AppendDeliveryEventInput,
  CreateDeliveryInput,
  CreateDeliveryMessageInput,
  DeliveryAttemptRepository,
  DeliveryEventRepository,
  DeliveryMessageRepository,
  DeliveryRepository,
  UpdateDeliveryProjectionInput,
} from "../delivery-contracts.js";
import {
  toDelivery,
  toDeliveryAttempt,
  toDeliveryEvent,
  toDeliveryMessage,
} from "./delivery-mappers.js";
import { assertVersionedWrite, toPrismaJson } from "./repository-helpers.js";

type DatabaseClient = Prisma.TransactionClient | PrismaClient;

export class PrismaDeliveryRepository implements DeliveryRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async create(input: CreateDeliveryInput): Promise<Delivery> {
    return toDelivery(
      await this.client.delivery.create({
        data: {
          ...input,
          schedulePolicy: toPrismaJson(input.schedulePolicy),
        },
      }),
    );
  }

  public async findById(
    scope: AiTenantScope,
    id: string,
  ): Promise<Delivery | null> {
    const record = await this.client.delivery.findFirst({
      where: { ...scope, id },
    });
    return record === null ? null : toDelivery(record);
  }

  public async findByIdempotencyKey(
    scope: AiTenantScope,
    idempotencyKey: string,
  ): Promise<Delivery | null> {
    const record = await this.client.delivery.findUnique({
      where: {
        organizationId_workspaceId_idempotencyKey: {
          ...scope,
          idempotencyKey,
        },
      },
    });
    return record === null ? null : toDelivery(record);
  }

  public async findByProviderMessage(
    provider: EmailProvider,
    providerMessageId: string,
  ): Promise<Delivery | null> {
    const record = await this.client.delivery.findFirst({
      where: { provider, providerMessageId },
    });
    return record === null ? null : toDelivery(record);
  }

  public async list(
    scope: AiTenantScope,
    query: DeliveryListQuery,
  ): Promise<Page<Delivery>> {
    const where: Prisma.DeliveryWhereInput = {
      ...scope,
      ...(query.contactId === undefined ? {} : { contactId: query.contactId }),
      ...(query.senderIdentityId === undefined
        ? {}
        : { senderIdentityId: query.senderIdentityId }),
      ...(query.status === undefined ? {} : { status: query.status }),
    };
    const [records, total] = await Promise.all([
      this.client.delivery.findMany({
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        where,
      }),
      this.client.delivery.count({ where }),
    ]);
    return {
      items: records.map(toDelivery),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  public async updateProjection(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    input: UpdateDeliveryProjectionInput,
  ): Promise<Delivery> {
    const result = await this.client.delivery.updateMany({
      data: { ...input, version: { increment: 1 } },
      where: { ...scope, id, version: expectedVersion },
    });
    assertVersionedWrite(result.count, "Delivery", id);
    const updated = await this.findById(scope, id);
    if (updated === null) {
      throw new RecordNotFoundError("Delivery", id);
    }
    return updated;
  }
}

export class PrismaDeliveryMessageRepository implements DeliveryMessageRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async create(
    input: CreateDeliveryMessageInput,
  ): Promise<DeliveryMessage> {
    return toDeliveryMessage(
      await this.client.deliveryMessage.create({ data: input }),
    );
  }

  public async findByDeliveryId(
    scope: AiTenantScope,
    deliveryId: string,
  ): Promise<DeliveryMessage | null> {
    const record = await this.client.deliveryMessage.findFirst({
      where: { ...scope, deliveryId },
    });
    return record === null ? null : toDeliveryMessage(record);
  }

  public async findByUnsubscribeTokenHash(
    unsubscribeTokenHash: string,
  ): Promise<DeliveryMessage | null> {
    const record = await this.client.deliveryMessage.findUnique({
      where: { unsubscribeTokenHash },
    });
    return record === null ? null : toDeliveryMessage(record);
  }
}

export class PrismaDeliveryEventRepository implements DeliveryEventRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async append(input: AppendDeliveryEventInput): Promise<DeliveryEvent> {
    return toDeliveryEvent(
      await this.client.deliveryEvent.create({
        data: {
          ...input,
          metadata: toPrismaJson(input.metadata),
        },
      }),
    );
  }

  public async list(
    scope: AiTenantScope,
    deliveryId: string,
  ): Promise<readonly DeliveryEvent[]> {
    const records = await this.client.deliveryEvent.findMany({
      orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
      where: { ...scope, deliveryId },
    });
    return records.map(toDeliveryEvent);
  }
}

export class PrismaDeliveryAttemptRepository implements DeliveryAttemptRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async append(
    input: AppendDeliveryAttemptInput,
  ): Promise<DeliveryAttempt> {
    return toDeliveryAttempt(
      await this.client.deliveryAttempt.create({
        data: {
          ...input,
          providerResponse:
            input.providerResponse === null
              ? Prisma.DbNull
              : toPrismaJson(input.providerResponse),
        },
      }),
    );
  }

  public async list(
    scope: AiTenantScope,
    deliveryId: string,
  ): Promise<readonly DeliveryAttempt[]> {
    const records = await this.client.deliveryAttempt.findMany({
      orderBy: [
        { attemptNumber: "asc" },
        { sequence: "asc" },
        { createdAt: "asc" },
      ],
      where: { ...scope, deliveryId },
    });
    return records.map(toDeliveryAttempt);
  }
}

export const mapDeliveryRecord = (record: PrismaDelivery): Delivery =>
  toDelivery(record);
