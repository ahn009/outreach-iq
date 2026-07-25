import {
  createWorkspaceSchema,
  workspaceSchema,
  type CreateWorkspaceInput,
  type Workspace,
} from "../../domain/index.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { SoftDeleteCommand, WorkspaceRepository } from "../contracts.js";
import { assertVersionedWrite, toPrismaJson } from "./repository-helpers.js";

export class PrismaWorkspaceRepository implements WorkspaceRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async create(input: CreateWorkspaceInput): Promise<Workspace> {
    const data = createWorkspaceSchema.parse(input);
    const workspace = await this.client.workspace.create({
      data: {
        ...data,
        metadata: toPrismaJson(data.metadata),
      },
    });

    return workspaceSchema.parse(workspace);
  }

  public async findById(id: string): Promise<Workspace | null> {
    const workspace = await this.client.workspace.findFirst({
      where: {
        deletedAt: null,
        id,
      },
    });

    return workspace === null ? null : workspaceSchema.parse(workspace);
  }

  public async listByOrganization(
    organizationId: string,
  ): Promise<readonly Workspace[]> {
    const workspaces = await this.client.workspace.findMany({
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      where: {
        deletedAt: null,
        organizationId,
      },
    });

    return workspaces.map((workspace) => workspaceSchema.parse(workspace));
  }

  public async softDelete(command: SoftDeleteCommand): Promise<void> {
    const result = await this.client.workspace.updateMany({
      data: {
        deletedAt: new Date(),
        isDefault: false,
        version: {
          increment: 1,
        },
      },
      where: {
        deletedAt: null,
        id: command.id,
        version: command.expectedVersion,
      },
    });

    assertVersionedWrite(result.count, "Workspace", command.id);
  }
}
