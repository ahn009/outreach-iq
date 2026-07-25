import {
  createRoleSchema,
  roleSchema,
  type CreateRoleInput,
  type Role,
} from "../../domain/index.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { RoleRepository, SoftDeleteCommand } from "../contracts.js";
import { assertVersionedWrite } from "./repository-helpers.js";

export class PrismaRoleRepository implements RoleRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async create(input: CreateRoleInput): Promise<Role> {
    const data = createRoleSchema.parse(input);
    const role = await this.client.role.create({ data });

    return roleSchema.parse(role);
  }

  public async findByKey(
    organizationId: string,
    key: string,
  ): Promise<Role | null> {
    const role = await this.client.role.findFirst({
      where: {
        deletedAt: null,
        key,
        organizationId,
      },
    });

    return role === null ? null : roleSchema.parse(role);
  }

  public async listByOrganization(
    organizationId: string,
  ): Promise<readonly Role[]> {
    const roles = await this.client.role.findMany({
      orderBy: {
        key: "asc",
      },
      where: {
        deletedAt: null,
        organizationId,
      },
    });

    return roles.map((role) => roleSchema.parse(role));
  }

  public async softDelete(command: SoftDeleteCommand): Promise<void> {
    const result = await this.client.role.updateMany({
      data: {
        deletedAt: new Date(),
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

    assertVersionedWrite(result.count, "Role", command.id);
  }
}
