import {
  companyListQuerySchema,
  companySchema,
  createCompanySchema,
  updateCompanySchema,
  type Company,
  type CompanyListQuery,
  type CreateCompanyInput,
  type Page,
  type UpdateCompanyInput,
} from "../../domain/index.js";
import { Prisma } from "../../generated/prisma/client.js";
import type {
  CompanyRepository,
  DuplicateCandidateValues,
  TenantScope,
} from "../lead-contracts.js";
import type { SoftDeleteCommand } from "../contracts.js";
import { assertVersionedWrite } from "./repository-helpers.js";
import {
  normalizeComparableText,
  normalizeDomain,
  normalizePhone,
  normalizeUrl,
} from "./lead-normalization.js";

export class PrismaCompanyRepository implements CompanyRepository {
  public constructor(private readonly client: Prisma.TransactionClient) {}

  public async create(input: CreateCompanyInput): Promise<Company> {
    const data = createCompanySchema.parse(input);
    const company = await this.client.company.create({
      data: {
        ...data,
        country: data.country?.toUpperCase() ?? null,
        normalizedDomain: normalizeDomain(data.domain ?? data.website),
        normalizedLinkedinUrl: normalizeUrl(data.linkedinUrl),
        normalizedName: normalizeComparableText(data.name),
        normalizedPhone: normalizePhone(data.phone),
      },
    });
    return companySchema.parse(company);
  }

  public async findById(
    scope: TenantScope,
    id: string,
  ): Promise<Company | null> {
    const company = await this.client.company.findFirst({
      where: { ...scope, deletedAt: null, id },
    });
    return company === null ? null : companySchema.parse(company);
  }

  public async list(
    scope: TenantScope,
    input: CompanyListQuery,
  ): Promise<Page<Company>> {
    const query = companyListQuerySchema.parse(input);
    const filters: Prisma.Sql[] = [
      Prisma.sql`c."organization_id" = ${scope.organizationId}::uuid`,
      Prisma.sql`c."workspace_id" = ${scope.workspaceId}::uuid`,
      Prisma.sql`c."deleted_at" IS NULL`,
    ];
    if (query.country !== undefined) {
      filters.push(Prisma.sql`c."country" = ${query.country.toUpperCase()}`);
    }
    if (query.industry !== undefined) {
      filters.push(Prisma.sql`c."industry" ILIKE ${query.industry}`);
    }
    if (query.tagId !== undefined) {
      filters.push(Prisma.sql`
        EXISTS (
          SELECT 1 FROM "company_tags" ct
          WHERE ct."company_id" = c."id"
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
          WHERE lm."company_id" = c."id"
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
            coalesce(c."name", '') || ' ' ||
            coalesce(c."legal_name", '') || ' ' ||
            coalesce(c."domain", '') || ' ' ||
            coalesce(c."industry", '') || ' ' ||
            coalesce(c."city", '') || ' ' ||
            coalesce(c."country", '')
          ) @@ websearch_to_tsquery('simple', ${query.search})
          OR c."normalized_name" % ${normalizeComparableText(query.search)}
        )
      `);
    }
    const sort = {
      createdAt: Prisma.sql`c."created_at"`,
      employeeCount: Prisma.sql`c."employee_count"`,
      name: Prisma.sql`c."name"`,
      updatedAt: Prisma.sql`c."updated_at"`,
    }[query.sortBy];
    const direction =
      query.sortDirection === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const where = Prisma.join(filters, " AND ");
    const offset = (query.page - 1) * query.pageSize;
    const [identifiers, count] = await Promise.all([
      this.client.$queryRaw<readonly { id: string }[]>`
        SELECT c."id"
        FROM "companies" c
        WHERE ${where}
        ORDER BY ${sort} ${direction}, c."id" ASC
        LIMIT ${query.pageSize}
        OFFSET ${offset}
      `,
      this.client.$queryRaw<readonly { total: number }[]>`
        SELECT COUNT(*)::integer AS "total"
        FROM "companies" c
        WHERE ${where}
      `,
    ]);
    const records = await this.client.company.findMany({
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
      items: records.map((record) => companySchema.parse(record)),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  public async update(
    scope: TenantScope,
    id: string,
    input: UpdateCompanyInput,
  ): Promise<Company> {
    const data = updateCompanySchema.parse(input);
    const { expectedVersion, ...changes } = data;
    const normalized: Prisma.CompanyUncheckedUpdateManyInput = {
      version: { increment: 1 },
    };
    if (changes.city !== undefined) normalized.city = changes.city;
    if (changes.companySize !== undefined)
      normalized.companySize = changes.companySize;
    if (changes.description !== undefined)
      normalized.description = changes.description;
    if (changes.employeeCount !== undefined)
      normalized.employeeCount = changes.employeeCount;
    if (changes.headquarters !== undefined)
      normalized.headquarters = changes.headquarters;
    if (changes.industry !== undefined) normalized.industry = changes.industry;
    if (changes.legalName !== undefined)
      normalized.legalName = changes.legalName;
    if (changes.source !== undefined) normalized.source = changes.source;
    if (changes.website !== undefined) normalized.website = changes.website;
    if (changes.country !== undefined) {
      normalized.country = changes.country?.toUpperCase() ?? null;
    }
    if (changes.domain !== undefined) {
      normalized.domain = changes.domain;
    }
    if (changes.domain !== undefined || changes.website !== undefined) {
      normalized.normalizedDomain = normalizeDomain(
        changes.domain ?? changes.website ?? null,
      );
    }
    if (changes.linkedinUrl !== undefined) {
      normalized.linkedinUrl = changes.linkedinUrl;
      normalized.normalizedLinkedinUrl = normalizeUrl(changes.linkedinUrl);
    }
    if (changes.name !== undefined) {
      normalized.name = changes.name;
      normalized.normalizedName = normalizeComparableText(changes.name);
    }
    if (changes.phone !== undefined) {
      normalized.phone = changes.phone;
      normalized.normalizedPhone = normalizePhone(changes.phone);
    }
    const result = await this.client.company.updateMany({
      data: normalized,
      where: { ...scope, deletedAt: null, id, version: expectedVersion },
    });
    assertVersionedWrite(result.count, "Company", id);
    const company = await this.findById(scope, id);
    if (company === null) {
      throw new Error(`Company ${id} disappeared after update.`);
    }
    return company;
  }

  public async softDelete(
    scope: TenantScope,
    command: SoftDeleteCommand,
  ): Promise<void> {
    const result = await this.client.company.updateMany({
      data: { deletedAt: new Date(), version: { increment: 1 } },
      where: {
        ...scope,
        deletedAt: null,
        id: command.id,
        version: command.expectedVersion,
      },
    });
    assertVersionedWrite(result.count, "Company", command.id);
  }

  public async findDuplicateCandidates(
    scope: TenantScope,
    values: DuplicateCandidateValues,
    limit = 20,
  ): Promise<readonly Company[]> {
    const candidates = await this.client.company.findMany({
      take: limit,
      where: {
        ...scope,
        deletedAt: null,
        OR: [
          ...(values.domain === undefined
            ? []
            : [{ normalizedDomain: normalizeDomain(values.domain) }]),
          ...(values.companyName === undefined
            ? []
            : [
                {
                  normalizedName: {
                    contains: normalizeComparableText(values.companyName),
                  },
                },
              ]),
          ...(values.linkedinUrl === undefined
            ? []
            : [{ normalizedLinkedinUrl: normalizeUrl(values.linkedinUrl) }]),
          ...(values.phone === undefined
            ? []
            : [{ normalizedPhone: normalizePhone(values.phone) }]),
        ],
      },
    });
    return candidates.map((candidate) => companySchema.parse(candidate));
  }
}
