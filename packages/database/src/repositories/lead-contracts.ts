import type {
  AddLeadListMemberInput,
  ColumnMapping,
  Company,
  CompanyListQuery,
  Contact,
  ContactListQuery,
  CreateCompanyInput,
  CreateContactInput,
  CreateCustomFieldInput,
  CreateLeadListInput,
  CreateLeadNoteInput,
  CreateTagInput,
  CustomField,
  CustomFieldValue,
  DuplicateRuleSet,
  ImportJob,
  ImportRow,
  ImportRowStatus,
  ImportSourceType,
  ImportStatus,
  LeadEntityType,
  LeadList,
  LeadListMember,
  LeadNote,
  Page,
  Tag,
  UpdateCompanyInput,
  UpdateContactInput,
} from "../domain/index.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { SoftDeleteCommand } from "./contracts.js";

export interface CompanyRepository {
  create(input: CreateCompanyInput): Promise<Company>;
  findById(scope: TenantScope, id: string): Promise<Company | null>;
  list(scope: TenantScope, query: CompanyListQuery): Promise<Page<Company>>;
  update(
    scope: TenantScope,
    id: string,
    input: UpdateCompanyInput,
  ): Promise<Company>;
  softDelete(scope: TenantScope, command: SoftDeleteCommand): Promise<void>;
  findDuplicateCandidates(
    scope: TenantScope,
    values: DuplicateCandidateValues,
    limit?: number,
  ): Promise<readonly Company[]>;
}

export interface ContactRepository {
  create(input: CreateContactInput): Promise<Contact>;
  findById(scope: TenantScope, id: string): Promise<Contact | null>;
  list(scope: TenantScope, query: ContactListQuery): Promise<Page<Contact>>;
  update(
    scope: TenantScope,
    id: string,
    input: UpdateContactInput,
  ): Promise<Contact>;
  softDelete(scope: TenantScope, command: SoftDeleteCommand): Promise<void>;
  findDuplicateCandidates(
    scope: TenantScope,
    values: DuplicateCandidateValues,
    limit?: number,
  ): Promise<readonly Contact[]>;
}

export interface TaxonomyRepository {
  createTag(input: CreateTagInput): Promise<Tag>;
  listTags(scope: TenantScope): Promise<readonly Tag[]>;
  createList(input: CreateLeadListInput): Promise<LeadList>;
  listLists(scope: TenantScope): Promise<readonly LeadList[]>;
  addListMember(input: AddLeadListMemberInput): Promise<LeadListMember>;
  removeListMember(scope: TenantScope, memberId: string): Promise<void>;
  createNote(input: CreateLeadNoteInput): Promise<LeadNote>;
  listNotes(
    scope: TenantScope,
    entityType: LeadEntityType,
    entityId: string,
  ): Promise<readonly LeadNote[]>;
}

export interface CustomFieldRepository {
  create(input: CreateCustomFieldInput): Promise<CustomField>;
  list(
    scope: TenantScope,
    entityType?: LeadEntityType,
  ): Promise<readonly CustomField[]>;
  setValue(input: SetCustomFieldValueInput): Promise<void>;
}

export interface ImportRepository {
  createJob(input: CreateImportJobInput): Promise<ImportJob>;
  findJobById(scope: TenantScope, id: string): Promise<ImportJob | null>;
  listJobs(
    scope: TenantScope,
    page: number,
    pageSize: number,
  ): Promise<Page<ImportJob>>;
  replacePreviewRows(
    scope: TenantScope,
    importJobId: string,
    rows: readonly CreateImportRowInput[],
  ): Promise<void>;
  replaceErrors(
    scope: TenantScope,
    importJobId: string,
    errors: readonly CreateImportErrorInput[],
  ): Promise<void>;
  appendError(
    scope: TenantScope,
    importJobId: string,
    error: CreateImportErrorInput,
  ): Promise<void>;
  listRows(
    scope: TenantScope,
    importJobId: string,
    page: number,
    pageSize: number,
  ): Promise<Page<ImportRow>>;
  listRowsForCommit(
    scope: TenantScope,
    importJobId: string,
  ): Promise<readonly ImportRow[]>;
  markRowImported(
    scope: TenantScope,
    rowId: string,
    target: ImportedTarget,
  ): Promise<void>;
  updateJob(
    scope: TenantScope,
    id: string,
    update: UpdateImportJobInput,
  ): Promise<ImportJob>;
  createMapping(input: CreateColumnMappingInput): Promise<ColumnMapping>;
  listMappings(scope: TenantScope): Promise<readonly ColumnMapping[]>;
  getDefaultDuplicateRules(
    scope: TenantScope,
    entityType: LeadEntityType,
  ): Promise<DuplicateRuleSet | null>;
}

export interface LeadRepositories {
  readonly companies: CompanyRepository;
  readonly contacts: ContactRepository;
  readonly customFields: CustomFieldRepository;
  readonly imports: ImportRepository;
  readonly taxonomy: TaxonomyRepository;
}

export interface TenantScope {
  readonly organizationId: string;
  readonly workspaceId: string;
}

export interface DuplicateCandidateValues {
  readonly companyName?: string;
  readonly domain?: string;
  readonly email?: string;
  readonly linkedinUrl?: string;
  readonly phone?: string;
}

export interface SetCustomFieldValueInput extends TenantScope {
  readonly customFieldId: string;
  readonly entityId: string;
  readonly entityType: LeadEntityType;
  readonly value: CustomFieldValue;
}

export interface CreateImportJobInput extends TenantScope {
  readonly columnMapping: Readonly<Record<string, string>>;
  readonly createdByUserId: string | null;
  readonly sourceMetadata: Prisma.JsonObject;
  readonly sourceName: string;
  readonly sourceType: ImportSourceType;
}

export interface CreateImportRowInput {
  readonly duplicateMatches: Prisma.JsonArray;
  readonly normalizedData: Prisma.JsonObject;
  readonly originalData: Prisma.JsonObject;
  readonly rowNumber: number;
  readonly status: ImportRowStatus;
  readonly validationErrors: Prisma.JsonArray;
}

export interface CreateImportErrorInput {
  readonly originalData: Prisma.JsonObject;
  readonly reason: string;
  readonly rowNumber: number;
  readonly validationErrors: Prisma.JsonArray;
}

export interface UpdateImportJobInput {
  readonly duplicateCount?: number;
  readonly errorReport?: Prisma.JsonValue | null;
  readonly finishedAt?: Date | null;
  readonly progress?: number;
  readonly rowsFailed?: number;
  readonly rowsImported?: number;
  readonly rowsProcessed?: number;
  readonly startedAt?: Date | null;
  readonly status?: ImportStatus;
  readonly totalRows?: number;
}

export interface ImportedTarget {
  readonly companyId: string | null;
  readonly contactId: string | null;
}

export interface CreateColumnMappingInput extends TenantScope {
  readonly mapping: Readonly<Record<string, string>>;
  readonly name: string;
  readonly sourceType: ImportSourceType;
}
