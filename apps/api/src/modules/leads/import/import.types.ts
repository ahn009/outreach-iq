import type {
  DuplicateEvidence,
  ImportValidationIssue,
} from "@outreach-iq/database";

export const importColumnTargets = [
  "company.name",
  "company.legalName",
  "company.domain",
  "company.website",
  "company.industry",
  "company.companySize",
  "company.employeeCount",
  "company.headquarters",
  "company.country",
  "company.city",
  "company.phone",
  "company.linkedinUrl",
  "company.description",
  "contact.firstName",
  "contact.lastName",
  "contact.jobTitle",
  "contact.email",
  "contact.phone",
  "contact.linkedinUrl",
  "contact.timezone",
  "contact.language",
  "contact.status",
  "contact.notes",
] as const;

export type ImportColumnTarget = (typeof importColumnTargets)[number];
export type ImportCell = boolean | Date | number | string | null;
export type ImportSourceRow = Readonly<Record<string, ImportCell>>;
export type ColumnMappingDefinition = Readonly<
  Record<string, ImportColumnTarget>
>;

export interface ParsedTabularData {
  readonly headers: readonly string[];
  readonly rows: readonly ImportSourceRow[];
  readonly worksheet: string | null;
}

export interface NormalizedLeadRecord {
  readonly company: Readonly<Record<string, string | number | null>>;
  readonly contact: Readonly<Record<string, string | null>>;
}

export interface ValidatedImportRow {
  readonly duplicateMatches: readonly DuplicateEvidence[];
  readonly normalizedData: NormalizedLeadRecord;
  readonly originalData: ImportSourceRow;
  readonly rowNumber: number;
  readonly validationErrors: readonly ImportValidationIssue[];
}

export interface GoogleWorksheet {
  readonly id: number;
  readonly rowCount: number;
  readonly title: string;
}

export interface GoogleSheetReadRequest {
  readonly spreadsheetId: string;
  readonly worksheet: string;
}

export interface GoogleSheetsReader {
  listWorksheets(spreadsheetId: string): Promise<readonly GoogleWorksheet[]>;
  read(request: GoogleSheetReadRequest): Promise<ParsedTabularData>;
}

export interface GoogleSheetsCredentialProvider {
  getAccessToken(): Promise<string>;
}
