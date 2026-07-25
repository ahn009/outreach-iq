import {
  auditLogSchema,
  createAuditLogSchema,
  type AuditLog,
  type CreateAuditLogInput,
} from "../../domain/index.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { AuditLogRepository } from "../contracts.js";
import { toPrismaJson } from "./repository-helpers.js";

const DEFAULT_AUDIT_LOG_LIMIT = 100;
const MAX_AUDIT_LOG_LIMIT = 500;

export class PrismaAuditLogRepository implements AuditLogRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async append(input: CreateAuditLogInput): Promise<AuditLog> {
    const data = createAuditLogSchema.parse(input);
    const auditLog = await this.client.auditLog.create({
      data: {
        ...data,
        metadata: toPrismaJson(data.metadata),
      },
    });

    return auditLogSchema.parse(auditLog);
  }

  public async listByOrganization(
    organizationId: string,
    limit: number = DEFAULT_AUDIT_LOG_LIMIT,
  ): Promise<readonly AuditLog[]> {
    const auditLogs = await this.client.auditLog.findMany({
      orderBy: {
        createdAt: "desc",
      },
      take: Math.min(Math.max(limit, 1), MAX_AUDIT_LOG_LIMIT),
      where: {
        organizationId,
      },
    });

    return auditLogs.map((auditLog) => auditLogSchema.parse(auditLog));
  }
}
