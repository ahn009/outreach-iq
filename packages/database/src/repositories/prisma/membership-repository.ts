import {
  createMembershipSchema,
  membershipSchema,
  type CreateMembershipInput,
  type Membership,
} from "../../domain/index.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { MembershipRepository, SoftDeleteCommand } from "../contracts.js";
import { assertVersionedWrite } from "./repository-helpers.js";

export class PrismaMembershipRepository implements MembershipRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async create(input: CreateMembershipInput): Promise<Membership> {
    const data = createMembershipSchema.parse(input);
    const membership = await this.client.membership.create({
      data: {
        organizationId: data.organizationId,
        roleKey: data.roleKey,
        status: data.status,
        userId: data.userId,
        ...(data.joinedAt === undefined ? {} : { joinedAt: data.joinedAt }),
      },
    });

    return membershipSchema.parse(membership);
  }

  public async findByUser(
    organizationId: string,
    userId: string,
  ): Promise<Membership | null> {
    const membership = await this.client.membership.findFirst({
      where: {
        deletedAt: null,
        organizationId,
        userId,
      },
    });

    return membership === null ? null : membershipSchema.parse(membership);
  }

  public async listByOrganization(
    organizationId: string,
  ): Promise<readonly Membership[]> {
    const memberships = await this.client.membership.findMany({
      orderBy: {
        joinedAt: "asc",
      },
      where: {
        deletedAt: null,
        organizationId,
      },
    });

    return memberships.map((membership) => membershipSchema.parse(membership));
  }

  public async softDelete(command: SoftDeleteCommand): Promise<void> {
    const result = await this.client.membership.updateMany({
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

    assertVersionedWrite(result.count, "Membership", command.id);
  }
}
