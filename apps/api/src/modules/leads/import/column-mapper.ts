import { z } from "zod";

import type { ImportValidationIssue } from "@outreach-iq/database";

import {
  importColumnTargets,
  type ColumnMappingDefinition,
  type ImportSourceRow,
  type NormalizedLeadRecord,
} from "./import.types.js";

const mappingSchema = z.record(
  z.string().trim().min(1),
  z.enum(importColumnTargets),
);

const scalarToString = (value: unknown): string | null => {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (
    typeof value !== "string" &&
    typeof value !== "number" &&
    typeof value !== "boolean"
  ) {
    return null;
  }
  const text = `${value}`.trim();
  return text.length === 0 ? null : text;
};

export interface ColumnMappingResult {
  readonly issues: readonly ImportValidationIssue[];
  readonly record: NormalizedLeadRecord;
}

export const validateColumnMapping = (
  headers: readonly string[],
  mapping: unknown,
): ColumnMappingDefinition => {
  const parsed = mappingSchema.parse(mapping);
  const knownHeaders = new Set(headers);
  const unknownHeaders = Object.keys(parsed).filter(
    (header) => !knownHeaders.has(header),
  );
  if (unknownHeaders.length > 0) {
    throw new z.ZodError(
      unknownHeaders.map((header) => ({
        code: "custom",
        message: `Mapped column "${header}" does not exist in the source.`,
        path: [header],
      })),
    );
  }
  const targets = Object.values(parsed);
  const duplicateTarget = targets.find(
    (target, index) => targets.indexOf(target) !== index,
  );
  if (duplicateTarget !== undefined) {
    throw new z.ZodError([
      {
        code: "custom",
        message: `Target "${duplicateTarget}" is mapped more than once.`,
        path: [],
      },
    ]);
  }
  return parsed;
};

export const applyColumnMapping = (
  row: ImportSourceRow,
  mapping: ColumnMappingDefinition,
): ColumnMappingResult => {
  const company: Record<string, string | number | null> = {};
  const contact: Record<string, string | null> = {};
  const issues: ImportValidationIssue[] = [];

  for (const [header, target] of Object.entries(mapping)) {
    const value = scalarToString(row[header]);
    const [entity, field] = target.split(".") as [
      "company" | "contact",
      string,
    ];
    if (entity === "company") {
      company[field] =
        field === "employeeCount" && value !== null ? Number(value) : value;
    } else {
      contact[field] = value;
    }
  }

  if (Object.keys(company).length > 0 && !company.name) {
    issues.push({
      code: "REQUIRED_FIELD",
      field: "company.name",
      message: "Company name is required when importing company data.",
    });
  }
  if (Object.keys(contact).length > 0 && !contact.firstName) {
    issues.push({
      code: "REQUIRED_FIELD",
      field: "contact.firstName",
      message: "Contact first name is required when importing contact data.",
    });
  }
  if (Object.keys(company).length === 0 && Object.keys(contact).length === 0) {
    issues.push({
      code: "MAPPING_EMPTY",
      field: null,
      message: "At least one company or contact column must be mapped.",
    });
  }

  return { issues, record: { company, contact } };
};
