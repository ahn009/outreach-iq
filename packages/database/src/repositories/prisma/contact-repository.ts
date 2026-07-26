import {
  contactListQuerySchema,
  contactSchema,
  createContactSchema,
  updateContactSchema,
  type Contact,
  type ContactListQuery,
  type CreateContactInput,
  type Page,
  type UpdateContactInput,
} from "../../domain/index.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { SoftDeleteCommand } from "../contracts.js";
import type {
  ContactRepository,
  DuplicateCandidateValues,
  TenantScope,
} from "../lead-contracts.js";
import { assertVersionedWrite } from "./repository-helpers.js";
import { normalizePhone, normalizeUrl } from "./lead-normalization.js";

export class PrismaContactRepository implements ContactRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async create(input: CreateContactInput): Promise<Contact> {
    const data = createContactSchema.parse(input);
    const fullName = [data.firstName, data.lastName].filter(Boolean).join(" ");
    const contact = await this.client.contact.create({
      data: {
        ...data,
        fullName,
        normalizedEmail: data.email?.toLocaleLowerCase("en") ?? null,
        normalizedLinkedinUrl: normalizeUrl(data.linkedinUrl),
        normalizedPhone: normalizePhone(data.phone),
      },
    });
    return contactSchema.parse(contact);
  }

  public async findById(
    scope: TenantScope,
    id: string,
  ): Promise<Contact | null> {
    const contact = await this.client.contact.findFirst({
      where: { ...scope, deletedAt: null, id },
    });
    return contact === null ? null : contactSchema.parse(contact);
  }

  public async list(
    scope: TenantScope,
    input: ContactListQuery,
  ): Promise<Page<Contact>> {
    const query = contactListQuerySchema.parse(input);
    const filters: Prisma.Sql[] = [
      Prisma.sql`c."organization_id" = ${scope.organizationId}::uuid`,
      Prisma.sql`c."workspace_id" = ${scope.workspaceId}::uuid`,
      Prisma.sql`c."deleted_at" IS NULL`,
    ];
    if (query.companyId !== undefined) {
      filters.push(Prisma.sql`c."company_id" = ${query.companyId}::uuid`);
    }
    if (query.status !== undefined) {
      filters.push(Prisma.sql`c."status" = ${query.status}::"contact_status"`);
    }
    if (query.tagId !== undefined) {
      filters.push(Prisma.sql`
        EXISTS (
          SELECT 1 FROM "contact_tags" ct
          WHERE ct."contact_id" = c."id"
            AND ct."tag_id" = ${query.tagId}::uuid
            AND ct."organization_id" = c."organization_id"
            AND ct."workspace_id" = c."workspace_id"
        )
      `);
    }
    if (query.leadListId !== undefined) {
      filters.push(Prisma.sql`
        EXISTS (
          SELECT 1 FROM "lead_list_members" lm
          WHERE lm."contact_id" = c."id"
            AND lm."lead_list_id" = ${query.leadListId}::uuid
            AND lm."organization_id" = c."organization_id"
            AND lm."workspace_id" = c."workspace_id"
        )
      `);
    }
    if (query.search !== undefined) {
      filters.push(Prisma.sql`
        (
          to_tsvector(
            'simple',
            coalesce(c."full_name", '') || ' ' ||
            coalesce(c."email", '') || ' ' ||
            coalesce(c."job_title", '') || ' ' ||
            coalesce(c."phone", '')
          ) @@ websearch_to_tsquery('simple', ${query.search})
          OR c."full_name" % ${query.search}
        )
      `);
    }
    const sort = {
      createdAt: Prisma.sql`c."created_at"`,
      fullName: Prisma.sql`c."full_name"`,
      status: Prisma.sql`c."status"`,
      updatedAt: Prisma.sql`c."updated_at"`,
    }[query.sortBy];
    const direction =
      query.sortDirection === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const where = Prisma.join(filters, " AND ");
    const offset = (query.page - 1) * query.pageSize;
    const [identifiers, count] = await Promise.all([
      this.client.$queryRaw<readonly { id: string }[]>`
        SELECT c."id"
        FROM "contacts" c
        WHERE ${where}
        ORDER BY ${sort} ${direction}, c."id" ASC
        LIMIT ${query.pageSize}
        OFFSET ${offset}
      `,
      this.client.$queryRaw<readonly { total: number }[]>`
        SELECT COUNT(*)::integer AS "total"
        FROM "contacts" c
        WHERE ${where}
      `,
    ]);
    const records = await this.client.contact.findMany({
      where: { id: { in: identifiers.map(({ id }) => id) } },
    });
    const positions = new Map(
      identifiers.map(({ id }, index) => [id, index] as const),
    );
    records.sort(
      (left, right) =>
        (positions.get(left.id) ?? 0) - (positions.get(right.id) ?? 0),
    );
    const total = count[0]?.total ?? 0;
    return {
      items: records.map((record) => contactSchema.parse(record)),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  public async update(
    scope: TenantScope,
    id: string,
    input: UpdateContactInput,
  ): Promise<Contact> {
    const data = updateContactSchema.parse(input);
    const { expectedVersion, ...changes } = data;
    const existing = await this.findById(scope, id);
    if (existing === null) {
      assertVersionedWrite(0, "Contact", id);
    }
    const firstName = changes.firstName ?? existing?.firstName ?? "";
    const lastName =
      changes.lastName === undefined ? existing?.lastName : changes.lastName;
    const update: Prisma.ContactUncheckedUpdateManyInput = {
      fullName: [firstName, lastName].filter(Boolean).join(" "),
      version: { increment: 1 },
    };
    if (changes.companyId !== undefined) update.companyId = changes.companyId;
    if (changes.firstName !== undefined) update.firstName = changes.firstName;
    if (changes.jobTitle !== undefined) update.jobTitle = changes.jobTitle;
    if (changes.language !== undefined) update.language = changes.language;
    if (changes.lastName !== undefined) update.lastName = changes.lastName;
    if (changes.notes !== undefined) update.notes = changes.notes;
    if (changes.source !== undefined) update.source = changes.source;
    if (changes.status !== undefined) update.status = changes.status;
    if (changes.timezone !== undefined) update.timezone = changes.timezone;
    if (changes.email !== undefined) {
      update.email = changes.email;
      update.normalizedEmail = changes.email?.toLocaleLowerCase("en") ?? null;
    }
    if (changes.linkedinUrl !== undefined) {
      update.linkedinUrl = changes.linkedinUrl;
      update.normalizedLinkedinUrl = normalizeUrl(changes.linkedinUrl);
    }
    if (changes.phone !== undefined) {
      update.phone = changes.phone;
      update.normalizedPhone = normalizePhone(changes.phone);
    }
    const result = await this.client.contact.updateMany({
      data: update,
      where: { ...scope, deletedAt: null, id, version: expectedVersion },
    });
    assertVersionedWrite(result.count, "Contact", id);
    const contact = await this.findById(scope, id);
    if (contact === null) {
      throw new Error(`Contact ${id} disappeared after update.`);
    }
    return contact;
  }

  public async softDelete(
    scope: TenantScope,
    command: SoftDeleteCommand,
  ): Promise<void> {
    const result = await this.client.contact.updateMany({
      data: { deletedAt: new Date(), version: { increment: 1 } },
      where: {
        ...scope,
        deletedAt: null,
        id: command.id,
        version: command.expectedVersion,
      },
    });
    assertVersionedWrite(result.count, "Contact", command.id);
  }

  public async findDuplicateCandidates(
    scope: TenantScope,
    values: DuplicateCandidateValues,
    limit = 20,
  ): Promise<readonly Contact[]> {
    const records = await this.client.contact.findMany({
      take: limit,
      where: {
        ...scope,
        deletedAt: null,
        OR: [
          ...(values.email === undefined
            ? []
            : [{ normalizedEmail: values.email.toLocaleLowerCase("en") }]),
          ...(values.linkedinUrl === undefined
            ? []
            : [{ normalizedLinkedinUrl: normalizeUrl(values.linkedinUrl) }]),
          ...(values.phone === undefined
            ? []
            : [{ normalizedPhone: normalizePhone(values.phone) }]),
        ],
      },
    });
    return records.map((record) => contactSchema.parse(record));
  }
}
