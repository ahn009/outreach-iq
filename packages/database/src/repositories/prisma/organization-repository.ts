import {
  createOrganizationSchema,
  organizationSchema,
  type CreateOrganizationInput,
  type Organization,
} from "../../domain/index.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type {
  OrganizationRepository,
  SoftDeleteCommand,
} from "../contracts.js";
import { assertVersionedWrite, toPrismaJson } from "./repository-helpers.js";

export class PrismaOrganizationRepository implements OrganizationRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async create(input: CreateOrganizationInput): Promise<Organization> {
    const data = createOrganizationSchema.parse(input);
    const organization = await this.client.organization.create({
      data: {
        ...data,
        metadata: toPrismaJson(data.metadata),
      },
    });

    return organizationSchema.parse(organization);
  }

  public async findById(id: string): Promise<Organization | null> {
    const organization = await this.client.organization.findFirst({
      where: {
        deletedAt: null,
        id,
      },
    });

    return organization === null
      ? null
      : organizationSchema.parse(organization);
  }

  public async findBySlug(slug: string): Promise<Organization | null> {
    const organization = await this.client.organization.findFirst({
      where: {
        deletedAt: null,
        slug,
      },
    });

    return organization === null
      ? null
      : organizationSchema.parse(organization);
  }

  public async softDelete(command: SoftDeleteCommand): Promise<void> {
    const result = await this.client.organization.updateMany({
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

    assertVersionedWrite(result.count, "Organization", command.id);
  }
}
