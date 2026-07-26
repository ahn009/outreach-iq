import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  createLeadRepositories,
  PrismaLeadUnitOfWork,
} from "../../src/index.js";
import {
  connectTestDatabase,
  databaseClient,
  disconnectTestDatabase,
  repositories,
  resetTestDatabase,
} from "./test-context.js";

const leads = createLeadRepositories(databaseClient);

const createTenant = async (slug: string) => {
  const organization = await repositories.organizations.create({
    name: slug,
    slug,
  });
  const workspace = await repositories.workspaces.create({
    isDefault: true,
    name: "Primary",
    organizationId: organization.id,
    slug: "primary",
  });
  return {
    organizationId: organization.id,
    workspaceId: workspace.id,
  };
};

describe("lead repositories", () => {
  beforeAll(connectTestDatabase);
  beforeEach(resetTestDatabase);
  afterAll(disconnectTestDatabase);

  it("supports tenant-isolated CRUD, filtering, search, sorting, and pagination", async () => {
    const scope = await createTenant("tenant-one");
    const otherScope = await createTenant("tenant-two");
    const first = await leads.companies.create({
      ...scope,
      country: "ae",
      domain: "https://www.example.com",
      industry: "Hospitality",
      name: "Example Restaurant Group",
      phone: "+971 50 123 4567",
      website: "https://example.com",
    });
    await leads.companies.create({
      ...scope,
      country: "US",
      industry: "Technology",
      name: "Second Company",
    });
    await leads.companies.create({
      ...otherScope,
      name: "Hidden Tenant Company",
    });

    await expect(
      leads.companies.findById(otherScope, first.id),
    ).resolves.toBeNull();
    const search = await leads.companies.list(scope, {
      page: 1,
      pageSize: 1,
      search: "Restaurant",
      sortBy: "name",
      sortDirection: "asc",
    });
    expect(search).toMatchObject({
      page: 1,
      pageSize: 1,
      total: 1,
      totalPages: 1,
    });
    expect(search.items[0]).toMatchObject({
      country: "AE",
      name: "Example Restaurant Group",
      normalizedDomain: "example.com",
      normalizedName: "example restaurant group",
    });

    const updated = await leads.companies.update(scope, first.id, {
      expectedVersion: 1,
      industry: "Food & Beverage",
    });
    expect(updated).toMatchObject({ industry: "Food & Beverage", version: 2 });

    const contact = await leads.contacts.create({
      ...scope,
      companyId: first.id,
      email: "Owner@Example.com",
      firstName: "Aisha",
      lastName: "Khan",
      status: "active",
    });
    expect(contact).toMatchObject({
      fullName: "Aisha Khan",
      normalizedEmail: "owner@example.com",
    });
    const contacts = await leads.contacts.list(scope, {
      companyId: first.id,
      page: 1,
      pageSize: 25,
      search: "Aisha",
      status: "active",
    });
    expect(contacts.items).toHaveLength(1);
    await expect(
      leads.companies.findDuplicateCandidates(scope, {
        companyName: "Example Restaurant Group",
        domain: "example.com",
      }),
    ).resolves.toHaveLength(1);
    await expect(
      leads.contacts.findDuplicateCandidates(scope, {
        email: "OWNER@EXAMPLE.COM",
      }),
    ).resolves.toHaveLength(1);
    await expect(
      leads.contacts.create({
        ...otherScope,
        companyId: first.id,
        firstName: "Cross Tenant",
      }),
    ).rejects.toThrow();

    await leads.companies.softDelete(scope, {
      expectedVersion: updated.version,
      id: first.id,
    });
    await expect(leads.companies.findById(scope, first.id)).resolves.toBeNull();
  });

  it("persists tags, lists, memberships, notes, and typed custom values", async () => {
    const scope = await createTenant("taxonomy");
    const company = await leads.companies.create({ ...scope, name: "Acme" });
    const contact = await leads.contacts.create({
      ...scope,
      companyId: company.id,
      firstName: "Aisha",
    });
    const tag = await leads.taxonomy.createTag({
      ...scope,
      color: "#4F46E5",
      name: "High Priority",
    });
    await databaseClient.companyTag.create({
      data: { ...scope, companyId: company.id, tagId: tag.id },
    });
    const list = await leads.taxonomy.createList({
      ...scope,
      description: "Priority accounts",
      name: "Dubai Restaurants",
    });
    const member = await leads.taxonomy.addListMember({
      ...scope,
      companyId: company.id,
      contactId: null,
      entityType: "company",
      leadListId: list.id,
    });
    await expect(
      leads.companies.list(scope, {
        leadListId: list.id,
        page: 1,
        pageSize: 25,
        tagId: tag.id,
      }),
    ).resolves.toMatchObject({ total: 1 });
    await leads.taxonomy.createNote({
      ...scope,
      authorUserId: null,
      body: "Reached reception.",
      companyId: null,
      contactId: contact.id,
      entityType: "contact",
    });
    const field = await leads.customFields.create({
      ...scope,
      entityType: "company",
      isRequired: false,
      key: "menu_url",
      name: "Menu URL",
      options: [],
      position: 0,
      type: "url",
    });
    await leads.customFields.setValue({
      ...scope,
      customFieldId: field.id,
      entityId: company.id,
      entityType: "company",
      value: "https://example.com/menu",
    });

    await expect(leads.taxonomy.listTags(scope)).resolves.toHaveLength(1);
    await expect(leads.taxonomy.listLists(scope)).resolves.toHaveLength(1);
    await expect(
      leads.taxonomy.listNotes(scope, "contact", contact.id),
    ).resolves.toHaveLength(1);
    await expect(
      leads.customFields.list(scope, "company"),
    ).resolves.toHaveLength(1);
    await expect(
      databaseClient.companyCustomValue.findUnique({
        where: {
          companyId_customFieldId: {
            companyId: company.id,
            customFieldId: field.id,
          },
        },
      }),
    ).resolves.toMatchObject({ value: "https://example.com/menu" });

    await leads.taxonomy.removeListMember(scope, member.id);
    await expect(
      databaseClient.leadListMember.count({ where: { id: member.id } }),
    ).resolves.toBe(0);
  });

  it("stores preview history, errors, mappings, and duplicate rules", async () => {
    const scope = await createTenant("imports");
    const job = await leads.imports.createJob({
      ...scope,
      columnMapping: { Business: "company.name" },
      createdByUserId: null,
      sourceMetadata: { mimeType: "text/csv" },
      sourceName: "leads.csv",
      sourceType: "csv",
    });
    await leads.imports.replacePreviewRows(scope, job.id, [
      {
        duplicateMatches: [],
        normalizedData: { company: { name: "Acme" } },
        originalData: { Business: "Acme" },
        rowNumber: 2,
        status: "valid",
        validationErrors: [],
      },
    ]);
    await leads.imports.replaceErrors(scope, job.id, [
      {
        originalData: { Business: "" },
        reason: "Company name is required.",
        rowNumber: 3,
        validationErrors: [
          {
            code: "REQUIRED_FIELD",
            field: "company.name",
            message: "Required",
          },
        ],
      },
    ]);
    await leads.imports.appendError(scope, job.id, {
      originalData: { Business: "Broken" },
      reason: "Persistence failed.",
      rowNumber: 4,
      validationErrors: [],
    });
    await leads.imports.createMapping({
      ...scope,
      mapping: { Business: "company.name" },
      name: "Default CSV",
      sourceType: "csv",
    });
    await databaseClient.duplicateRuleSet.create({
      data: {
        ...scope,
        entityType: "company",
        isDefault: true,
        rules: [{ enabled: true, field: "domain", mode: "exact", weight: 1 }],
      },
    });

    await expect(leads.imports.listJobs(scope, 1, 25)).resolves.toMatchObject({
      total: 1,
    });
    await expect(
      leads.imports.listRows(scope, job.id, 1, 25),
    ).resolves.toMatchObject({
      total: 1,
    });
    await expect(
      leads.imports.listRowsForCommit(scope, job.id),
    ).resolves.toHaveLength(1);
    await expect(leads.imports.listMappings(scope)).resolves.toHaveLength(1);
    await expect(
      leads.imports.getDefaultDuplicateRules(scope, "company"),
    ).resolves.toMatchObject({ threshold: 0.8 });
    await expect(
      leads.imports.updateJob(scope, job.id, {
        progress: 100,
        rowsProcessed: 1,
        status: "preview_ready",
        totalRows: 1,
      }),
    ).resolves.toMatchObject({ progress: 100, status: "preview_ready" });
  });

  it("rolls back a complete lead transaction", async () => {
    const scope = await createTenant("rollback");
    const unitOfWork = new PrismaLeadUnitOfWork(databaseClient);
    await expect(
      unitOfWork.execute(scope, async (transaction) => {
        await transaction.companies.create({ ...scope, name: "Rolled Back" });
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    await expect(leads.companies.list(scope, {})).resolves.toMatchObject({
      total: 0,
    });
  });
});
