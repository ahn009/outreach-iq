import {
  createCustomFieldSchema,
  customFieldOptionSchema,
  customFieldSchema,
  customFieldValueSchema,
  type CreateCustomFieldInput,
  type CustomField,
  type LeadEntityType,
} from "../../domain/index.js";
import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.js";
import type {
  CustomFieldRepository,
  SetCustomFieldValueInput,
  TenantScope,
} from "../lead-contracts.js";
import { RecordNotFoundError } from "../../errors/record-not-found.js";
import { toPrismaJson } from "./repository-helpers.js";

export class PrismaCustomFieldRepository implements CustomFieldRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async create(input: CreateCustomFieldInput): Promise<CustomField> {
    const data = createCustomFieldSchema.parse(input);
    const customField = await this.client.customField.create({
      data: { ...data, options: toPrismaJson(data.options) },
    });
    return customFieldSchema.parse(customField);
  }

  public async list(
    scope: TenantScope,
    entityType?: LeadEntityType,
  ): Promise<readonly CustomField[]> {
    const fields = await this.client.customField.findMany({
      orderBy: [{ position: "asc" }, { name: "asc" }],
      where: {
        ...scope,
        deletedAt: null,
        ...(entityType === undefined ? {} : { entityType }),
      },
    });
    return fields.map((field) => customFieldSchema.parse(field));
  }

  public async setValue(input: SetCustomFieldValueInput): Promise<void> {
    const value = customFieldValueSchema.parse(input.value);
    const definition = await this.client.customField.findFirst({
      where: {
        deletedAt: null,
        entityType: input.entityType,
        id: input.customFieldId,
        organizationId: input.organizationId,
        workspaceId: input.workspaceId,
      },
    });
    if (definition === null) {
      throw new RecordNotFoundError("CustomField", input.customFieldId);
    }
    if (definition.type === "text") {
      z.string().parse(value);
    } else if (definition.type === "number") {
      z.number().finite().parse(value);
    } else if (definition.type === "boolean") {
      z.boolean().parse(value);
    } else if (definition.type === "date") {
      z.union([z.iso.date(), z.iso.datetime()]).parse(value);
    } else if (definition.type === "url") {
      z.url({ protocol: /^https?$/ }).parse(value);
    } else {
      const options = z
        .array(customFieldOptionSchema)
        .parse(definition.options);
      z.string()
        .refine((candidate) =>
          options.some((option) => option.value === candidate),
        )
        .parse(value);
    }
    const data = {
      customFieldId: input.customFieldId,
      organizationId: input.organizationId,
      value: toPrismaJson(value),
      workspaceId: input.workspaceId,
    };
    if (input.entityType === "company") {
      await this.client.companyCustomValue.upsert({
        create: { ...data, companyId: input.entityId },
        update: { value: toPrismaJson(value), version: { increment: 1 } },
        where: {
          companyId_customFieldId: {
            companyId: input.entityId,
            customFieldId: input.customFieldId,
          },
        },
      });
      return;
    }
    await this.client.contactCustomValue.upsert({
      create: { ...data, contactId: input.entityId },
      update: { value: toPrismaJson(value), version: { increment: 1 } },
      where: {
        contactId_customFieldId: {
          contactId: input.entityId,
          customFieldId: input.customFieldId,
        },
      },
    });
  }
}
