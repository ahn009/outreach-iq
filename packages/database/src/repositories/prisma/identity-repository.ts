import {
  tenantContextSchema,
  userSchema,
  type TenantContext,
  type User,
} from "../../domain/index.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { RecordNotFoundError } from "../../errors/record-not-found.js";
import type {
  IdentityRepository,
  ProfileUpdate,
} from "../identity-contracts.js";

export class PrismaIdentityRepository implements IdentityRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async deleteRegistrationIdentity(userId: string): Promise<boolean> {
    const result = await this.client.user.deleteMany({
      where: {
        id: userId,
      },
    });

    return result.count > 0;
  }

  public async findUserById(userId: string): Promise<User | null> {
    const user = await this.client.user.findFirst({
      where: {
        deletedAt: null,
        id: userId,
      },
    });

    return user === null ? null : userSchema.parse(user);
  }

  public async resolveTenantContext(
    userId: string,
    organizationId?: string,
    workspaceId?: string,
  ): Promise<TenantContext | null> {
    const user = await this.client.user.findFirst({
      include: {
        memberships: {
          include: {
            organization: {
              include: {
                workspaces: {
                  orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
                  take: 1,
                  where: {
                    deletedAt: null,
                    ...(workspaceId === undefined ? {} : { id: workspaceId }),
                  },
                },
              },
            },
            role: true,
          },
          orderBy: {
            joinedAt: "asc",
          },
          take: 1,
          where: {
            deletedAt: null,
            status: "active",
            ...(organizationId === undefined ? {} : { organizationId }),
            organization: {
              deletedAt: null,
            },
            role: {
              deletedAt: null,
            },
          },
        },
      },
      where: {
        deletedAt: null,
        id: userId,
      },
    });

    const membership = user?.memberships[0];
    const workspace = membership?.organization.workspaces[0];

    if (user === null || membership === undefined || workspace === undefined) {
      return null;
    }

    return tenantContextSchema.parse({
      membership,
      organization: membership.organization,
      role: membership.role,
      user,
      workspace,
    });
  }

  public async updateProfile(
    userId: string,
    update: ProfileUpdate,
  ): Promise<User> {
    const result = await this.client.user.updateMany({
      data: {
        ...update,
        version: {
          increment: 1,
        },
      },
      where: {
        deletedAt: null,
        id: userId,
      },
    });

    if (result.count === 0) {
      throw new RecordNotFoundError("User", userId);
    }

    const user = await this.client.user.findUnique({
      where: {
        id: userId,
      },
    });

    if (user === null) {
      throw new RecordNotFoundError("User", userId);
    }

    return userSchema.parse(user);
  }
}
