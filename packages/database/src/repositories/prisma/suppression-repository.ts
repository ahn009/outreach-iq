import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type {
  AiTenantScope,
  GlobalSuppression,
  WorkspaceSuppression,
} from "../../domain/index.js";
import { RecordNotFoundError } from "../../errors/record-not-found.js";
import type {
  CreateWorkspaceSuppressionInput,
  SuppressionRepository,
} from "../delivery-contracts.js";
import {
  toGlobalSuppression,
  toWorkspaceSuppression,
} from "./delivery-mappers.js";
import { assertVersionedWrite } from "./repository-helpers.js";

type DatabaseClient = Prisma.TransactionClient | PrismaClient;

export class PrismaSuppressionRepository implements SuppressionRepository {
  public constructor(private readonly client: DatabaseClient) {}

  public async createWorkspace(
    input: CreateWorkspaceSuppressionInput,
  ): Promise<WorkspaceSuppression> {
    return toWorkspaceSuppression(
      await this.client.workspaceSuppression.create({ data: input }),
    );
  }

  public async deactivateWorkspace(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    deletedAt: Date,
  ): Promise<WorkspaceSuppression> {
    const result = await this.client.workspaceSuppression.updateMany({
      data: {
        deletedAt,
        isActive: false,
        version: { increment: 1 },
      },
      where: {
        ...scope,
        deletedAt: null,
        id,
        isActive: true,
        version: expectedVersion,
      },
    });
    assertVersionedWrite(result.count, "WorkspaceSuppression", id);
    const record = await this.client.workspaceSuppression.findFirst({
      where: { ...scope, id },
    });
    if (record === null) {
      throw new RecordNotFoundError("WorkspaceSuppression", id);
    }
    return toWorkspaceSuppression(record);
  }

  public async findActiveGlobal(
    emailHash: string,
  ): Promise<GlobalSuppression | null> {
    const record = await this.client.globalSuppression.findUnique({
      where: { emailHash },
    });
    return record === null ? null : toGlobalSuppression(record);
  }

  public async findActiveWorkspace(
    scope: AiTenantScope,
    emailHash: string,
  ): Promise<WorkspaceSuppression | null> {
    const record = await this.client.workspaceSuppression.findFirst({
      orderBy: { createdAt: "desc" },
      where: {
        ...scope,
        deletedAt: null,
        emailHash,
        isActive: true,
      },
    });
    return record === null ? null : toWorkspaceSuppression(record);
  }

  public async listWorkspace(
    scope: AiTenantScope,
  ): Promise<readonly WorkspaceSuppression[]> {
    const records = await this.client.workspaceSuppression.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      where: { ...scope, deletedAt: null, isActive: true },
    });
    return records.map(toWorkspaceSuppression);
  }
}
