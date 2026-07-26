import type { Company, Contact, LeadRepositories } from "@outreach-iq/database";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthenticatedRequestContext } from "../src/modules/authentication/authentication.types.js";
import type { LeadAuditService } from "../src/modules/leads/lead-audit.service.js";
import { LeadAuditService as ConcreteLeadAuditService } from "../src/modules/leads/lead-audit.service.js";
import { LeadManagementService } from "../src/modules/leads/lead-management.service.js";

const organizationId = "50000000-0000-4000-8000-000000000001";
const workspaceId = "50000000-0000-4000-8000-000000000002";
const userId = "50000000-0000-4000-8000-000000000003";
const entityId = "50000000-0000-4000-8000-000000000004";
const now = new Date("2026-07-26T00:00:00.000Z");

const tenant = {
  membership: {
    createdAt: now,
    deletedAt: null,
    id: entityId,
    joinedAt: now,
    organizationId,
    roleKey: "owner",
    status: "active",
    updatedAt: now,
    userId,
    version: 1,
  },
  organization: {
    createdAt: now,
    deletedAt: null,
    id: organizationId,
    logo: null,
    metadata: {},
    name: "Organization",
    plan: "starter",
    slug: "organization",
    updatedAt: now,
    version: 1,
  },
  role: {
    createdAt: now,
    deletedAt: null,
    description: null,
    id: entityId,
    isSystem: true,
    key: "owner",
    name: "Owner",
    organizationId,
    permissions: ["leads.read", "leads.manage", "imports.manage"],
    updatedAt: now,
    version: 1,
  },
  session: { expiresAt: now.toISOString(), id: entityId },
  user: {
    createdAt: now,
    deletedAt: null,
    email: "owner@example.com",
    emailVerified: true,
    id: userId,
    image: null,
    name: "Owner",
    updatedAt: now,
    version: 1,
  },
  workspace: {
    createdAt: now,
    deletedAt: null,
    id: workspaceId,
    isDefault: true,
    metadata: {},
    name: "Workspace",
    organizationId,
    slug: "workspace",
    updatedAt: now,
    version: 1,
  },
  correlationId: "correlation",
  requestId: "request",
} satisfies AuthenticatedRequestContext;

const metadata = {
  correlationId: "correlation",
  ipAddress: "127.0.0.1",
  requestId: "request",
  userAgent: "vitest",
};

const company: Company = {
  city: null,
  companySize: null,
  country: null,
  createdAt: now,
  deletedAt: null,
  description: null,
  domain: null,
  employeeCount: null,
  headquarters: null,
  id: entityId,
  industry: null,
  legalName: null,
  linkedinUrl: null,
  name: "Acme",
  normalizedDomain: null,
  normalizedLinkedinUrl: null,
  normalizedName: "acme",
  normalizedPhone: null,
  organizationId,
  phone: null,
  source: "manual",
  updatedAt: now,
  version: 1,
  website: null,
  workspaceId,
};

const contact: Contact = {
  companyId: null,
  createdAt: now,
  deletedAt: null,
  email: null,
  firstName: "Aisha",
  fullName: "Aisha",
  id: entityId,
  jobTitle: null,
  language: null,
  lastName: null,
  linkedinUrl: null,
  normalizedEmail: null,
  normalizedLinkedinUrl: null,
  normalizedPhone: null,
  notes: null,
  organizationId,
  phone: null,
  source: "manual",
  status: "active",
  timezone: null,
  updatedAt: now,
  version: 1,
  workspaceId,
};

const createRepositories = () => ({
  companies: {
    create: vi.fn().mockResolvedValue(company),
    findById: vi.fn().mockResolvedValue(company),
    list: vi.fn().mockResolvedValue({
      items: [company],
      page: 1,
      pageSize: 25,
      total: 1,
      totalPages: 1,
    }),
    softDelete: vi.fn().mockResolvedValue(undefined),
    update: vi.fn().mockResolvedValue({ ...company, name: "Updated" }),
  },
  contacts: {
    create: vi.fn().mockResolvedValue(contact),
    findById: vi.fn().mockResolvedValue(contact),
    list: vi.fn().mockResolvedValue({
      items: [contact],
      page: 1,
      pageSize: 25,
      total: 1,
      totalPages: 1,
    }),
    softDelete: vi.fn().mockResolvedValue(undefined),
    update: vi.fn().mockResolvedValue({ ...contact, firstName: "Updated" }),
  },
  customFields: {
    create: vi.fn().mockResolvedValue({ id: entityId }),
    list: vi.fn().mockResolvedValue([]),
    setValue: vi.fn().mockResolvedValue(undefined),
  },
  imports: {},
  taxonomy: {
    addListMember: vi.fn().mockResolvedValue({ id: entityId }),
    createList: vi.fn().mockResolvedValue({ id: entityId, name: "List" }),
    createNote: vi.fn().mockResolvedValue({ id: entityId }),
    createTag: vi.fn().mockResolvedValue({ id: entityId, name: "Tag" }),
    listLists: vi.fn().mockResolvedValue([]),
    listNotes: vi.fn().mockResolvedValue([]),
    listTags: vi.fn().mockResolvedValue([]),
  },
});

describe("lead management service", () => {
  const repositories = createRepositories();
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new LeadManagementService(
    repositories as unknown as LeadRepositories,
    audit as unknown as LeadAuditService,
  );

  beforeEach(() => vi.clearAllMocks());

  it("scopes company and contact CRUD and records mutating audit events", async () => {
    await expect(
      service.createCompany({ name: "Acme" }, tenant, metadata),
    ).resolves.toEqual(company);
    await service.listCompanies({}, tenant);
    await service.getCompany(entityId, tenant);
    await service.updateCompany(
      entityId,
      { expectedVersion: 1, name: "Updated" },
      tenant,
      metadata,
    );
    await service.deleteCompany(entityId, 1, tenant, metadata);

    await expect(
      service.createContact({ firstName: "Aisha" }, tenant, metadata),
    ).resolves.toEqual(contact);
    await service.listContacts({}, tenant);
    await service.getContact(entityId, tenant);
    await service.updateContact(
      entityId,
      { expectedVersion: 1, firstName: "Updated" },
      tenant,
      metadata,
    );
    await service.deleteContact(entityId, 1, tenant, metadata);

    expect(repositories.companies.create).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId, workspaceId }),
    );
    expect(repositories.contacts.list).toHaveBeenCalledWith(
      { organizationId, workspaceId },
      {},
    );
    expect(audit.record).toHaveBeenCalledTimes(6);
  });

  it("delegates tenant-scoped taxonomy, custom field, list, and note operations", async () => {
    await service.createTag({ name: "Warm" }, tenant);
    await service.listTags(tenant);
    await service.createList({ name: "Dubai" }, tenant);
    await service.listLists(tenant);
    await service.addListMember(entityId, "company", entityId, tenant);
    await service.createCustomField(
      {
        entityType: "company",
        isRequired: false,
        key: "menu_url",
        name: "Menu URL",
        options: [],
        position: 0,
        type: "url",
      },
      tenant,
      metadata,
    );
    await service.listCustomFields(tenant, "company");
    await service.setCustomFieldValue(
      entityId,
      "company",
      entityId,
      "https://example.com/menu",
      tenant,
      metadata,
    );
    await service.createNote("contact", entityId, "Called today", tenant);
    await service.listNotes("contact", entityId, tenant);

    expect(repositories.taxonomy.addListMember).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: entityId,
        contactId: null,
        organizationId,
      }),
    );
    expect(repositories.customFields.setValue).toHaveBeenCalledWith(
      expect.objectContaining({ customFieldId: entityId, workspaceId }),
    );
    expect(repositories.taxonomy.createNote).toHaveBeenCalledWith(
      expect.objectContaining({
        authorUserId: userId,
        companyId: null,
        contactId: entityId,
      }),
    );
  });
});

describe("lead audit service", () => {
  it("writes actor, tenant, request, and correlation metadata", async () => {
    const append = vi.fn().mockResolvedValue({ id: entityId });
    const service = new ConcreteLeadAuditService({ append } as never);
    await service.record(
      {
        action: "lead.company.updated",
        entityId,
        entityType: "company",
        metadata: { fields: ["name"] },
      },
      tenant,
      metadata,
    );
    expect(append).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: userId,
        correlationId: "correlation",
        organizationId,
        requestId: "request",
        workspaceId,
      }),
    );
  });
});
