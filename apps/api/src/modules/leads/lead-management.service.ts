import type {
  CompanyListQuery,
  ContactListQuery,
  CreateCompanyInput,
  CreateContactInput,
  CreateCustomFieldInput,
  CreateLeadListInput,
  CreateTagInput,
  LeadEntityType,
  LeadRepositories,
  UpdateCompanyInput,
  UpdateContactInput,
} from "@outreach-iq/database";

import type { RequestMetadata } from "../authentication/authentication.types.js";
import type { AuthenticatedRequestContext } from "../authentication/authentication.types.js";
import type { LeadAuditService } from "./lead-audit.service.js";

const scopeOf = (context: AuthenticatedRequestContext) => ({
  organizationId: context.organization.id,
  workspaceId: context.workspace.id,
});

export class LeadManagementService {
  public constructor(
    private readonly repositories: LeadRepositories,
    private readonly audit: LeadAuditService,
  ) {}

  public createCompany = async (
    input: Omit<CreateCompanyInput, "organizationId" | "workspaceId">,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ) => {
    const company = await this.repositories.companies.create({
      ...input,
      ...scopeOf(context),
    });
    await this.audit.record(
      {
        action: "lead.company.created",
        entityId: company.id,
        entityType: "company",
      },
      context,
      request,
    );
    return company;
  };

  public listCompanies = (
    query: CompanyListQuery,
    context: AuthenticatedRequestContext,
  ) => this.repositories.companies.list(scopeOf(context), query);

  public getCompany = (id: string, context: AuthenticatedRequestContext) =>
    this.repositories.companies.findById(scopeOf(context), id);

  public updateCompany = async (
    id: string,
    input: UpdateCompanyInput,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ) => {
    const company = await this.repositories.companies.update(
      scopeOf(context),
      id,
      input,
    );
    await this.audit.record(
      { action: "lead.company.updated", entityId: id, entityType: "company" },
      context,
      request,
    );
    return company;
  };

  public deleteCompany = async (
    id: string,
    expectedVersion: number,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<void> => {
    await this.repositories.companies.softDelete(scopeOf(context), {
      expectedVersion,
      id,
    });
    await this.audit.record(
      { action: "lead.company.deleted", entityId: id, entityType: "company" },
      context,
      request,
    );
  };

  public createContact = async (
    input: Omit<CreateContactInput, "organizationId" | "workspaceId">,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ) => {
    const contact = await this.repositories.contacts.create({
      ...input,
      ...scopeOf(context),
    });
    await this.audit.record(
      {
        action: "lead.contact.created",
        entityId: contact.id,
        entityType: "contact",
      },
      context,
      request,
    );
    return contact;
  };

  public listContacts = (
    query: ContactListQuery,
    context: AuthenticatedRequestContext,
  ) => this.repositories.contacts.list(scopeOf(context), query);

  public getContact = (id: string, context: AuthenticatedRequestContext) =>
    this.repositories.contacts.findById(scopeOf(context), id);

  public updateContact = async (
    id: string,
    input: UpdateContactInput,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ) => {
    const contact = await this.repositories.contacts.update(
      scopeOf(context),
      id,
      input,
    );
    await this.audit.record(
      { action: "lead.contact.updated", entityId: id, entityType: "contact" },
      context,
      request,
    );
    return contact;
  };

  public deleteContact = async (
    id: string,
    expectedVersion: number,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<void> => {
    await this.repositories.contacts.softDelete(scopeOf(context), {
      expectedVersion,
      id,
    });
    await this.audit.record(
      { action: "lead.contact.deleted", entityId: id, entityType: "contact" },
      context,
      request,
    );
  };

  public createTag = (
    input: Omit<CreateTagInput, "organizationId" | "workspaceId">,
    context: AuthenticatedRequestContext,
  ) => this.repositories.taxonomy.createTag({ ...input, ...scopeOf(context) });

  public listTags = (context: AuthenticatedRequestContext) =>
    this.repositories.taxonomy.listTags(scopeOf(context));

  public createList = (
    input: Omit<CreateLeadListInput, "organizationId" | "workspaceId">,
    context: AuthenticatedRequestContext,
  ) => this.repositories.taxonomy.createList({ ...input, ...scopeOf(context) });

  public listLists = (context: AuthenticatedRequestContext) =>
    this.repositories.taxonomy.listLists(scopeOf(context));

  public addListMember = (
    leadListId: string,
    entityType: LeadEntityType,
    entityId: string,
    context: AuthenticatedRequestContext,
  ) =>
    this.repositories.taxonomy.addListMember({
      companyId: entityType === "company" ? entityId : null,
      contactId: entityType === "contact" ? entityId : null,
      entityType,
      leadListId,
      ...scopeOf(context),
    });

  public createCustomField = async (
    input: Omit<CreateCustomFieldInput, "organizationId" | "workspaceId">,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ) => {
    const field = await this.repositories.customFields.create({
      ...input,
      ...scopeOf(context),
    });
    await this.audit.record(
      {
        action: "lead.custom_field.created",
        entityId: field.id,
        entityType: "custom_field",
      },
      context,
      request,
    );
    return field;
  };

  public listCustomFields = (
    context: AuthenticatedRequestContext,
    entityType?: LeadEntityType,
  ) => this.repositories.customFields.list(scopeOf(context), entityType);

  public setCustomFieldValue = async (
    customFieldId: string,
    entityType: LeadEntityType,
    entityId: string,
    value: string | number | boolean,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<void> => {
    await this.repositories.customFields.setValue({
      customFieldId,
      entityId,
      entityType,
      value,
      ...scopeOf(context),
    });
    await this.audit.record(
      {
        action: "lead.custom_field.value_changed",
        entityId,
        entityType,
        metadata: { customFieldId },
      },
      context,
      request,
    );
  };

  public createNote = (
    entityType: LeadEntityType,
    entityId: string,
    body: string,
    context: AuthenticatedRequestContext,
  ) =>
    this.repositories.taxonomy.createNote({
      authorUserId: context.user.id,
      body,
      companyId: entityType === "company" ? entityId : null,
      contactId: entityType === "contact" ? entityId : null,
      entityType,
      ...scopeOf(context),
    });

  public listNotes = (
    entityType: LeadEntityType,
    entityId: string,
    context: AuthenticatedRequestContext,
  ) =>
    this.repositories.taxonomy.listNotes(
      scopeOf(context),
      entityType,
      entityId,
    );
}
