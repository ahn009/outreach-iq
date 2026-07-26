import { parsePhoneNumberFromString } from "libphonenumber-js";
import countries from "i18n-iso-countries";
import { z } from "zod";

import type { ImportValidationIssue } from "@outreach-iq/database";

import type { NormalizedLeadRecord } from "./import.types.js";

const emailSchema = z.email();
const urlSchema = z.url({ protocol: /^https?$/ });
const contactStatuses = new Set([
  "active",
  "inactive",
  "invalid",
  "do_not_contact",
]);
const timezones = new Set(Intl.supportedValuesOf("timeZone"));

const addProtocol = (value: string): string =>
  /^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`;

const validateUrlField = (
  record: Record<string, string | number | null>,
  key: string,
  field: string,
  issues: ImportValidationIssue[],
): void => {
  const value = record[key];
  if (typeof value !== "string") {
    return;
  }
  const normalized = addProtocol(value);
  if (!urlSchema.safeParse(normalized).success) {
    issues.push({
      code: "INVALID_URL",
      field,
      message: `${field} must be a valid HTTP or HTTPS URL.`,
    });
    return;
  }
  record[key] = normalized;
};

const validatePhoneField = (
  record: Record<string, string | number | null>,
  key: string,
  field: string,
  country: string | undefined,
  issues: ImportValidationIssue[],
): void => {
  const value = record[key];
  if (typeof value !== "string") {
    return;
  }
  const parsed = parsePhoneNumberFromString(
    value,
    country as Parameters<typeof parsePhoneNumberFromString>[1],
  );
  if (parsed === undefined || !parsed.isValid()) {
    issues.push({
      code: "INVALID_PHONE",
      field,
      message: `${field} must be a valid international phone number.`,
    });
    return;
  }
  record[key] = parsed.number;
};

export const normalizeAndValidateLeadRecord = (
  input: NormalizedLeadRecord,
): {
  readonly issues: readonly ImportValidationIssue[];
  readonly record: NormalizedLeadRecord;
} => {
  const company: Record<string, string | number | null> = { ...input.company };
  const contact: Record<string, string | null> = { ...input.contact };
  const issues: ImportValidationIssue[] = [];

  const countryValue = company.country;
  if (typeof countryValue === "string") {
    const country = countryValue.toUpperCase();
    const isValid = /^[A-Z]{2}$/.test(country) && countries.isValid(country);
    if (!isValid) {
      issues.push({
        code: "INVALID_COUNTRY",
        field: "company.country",
        message: "Country must be a valid ISO 3166-1 alpha-2 code.",
      });
    } else {
      company.country = country;
    }
  }

  const employeeCount = company.employeeCount;
  if (
    employeeCount !== undefined &&
    employeeCount !== null &&
    (typeof employeeCount !== "number" ||
      !Number.isInteger(employeeCount) ||
      employeeCount < 0)
  ) {
    issues.push({
      code: "INVALID_NUMBER",
      field: "company.employeeCount",
      message: "Employee count must be a non-negative whole number.",
    });
  }

  validateUrlField(company, "website", "company.website", issues);
  validateUrlField(company, "linkedinUrl", "company.linkedinUrl", issues);
  validateUrlField(contact, "linkedinUrl", "contact.linkedinUrl", issues);

  const email = contact.email;
  if (typeof email === "string") {
    const normalized = email.toLocaleLowerCase("en");
    if (!emailSchema.safeParse(normalized).success) {
      issues.push({
        code: "INVALID_EMAIL",
        field: "contact.email",
        message: "Contact email must be valid.",
      });
    } else {
      contact.email = normalized;
    }
  }

  const country =
    typeof company.country === "string" ? company.country : undefined;
  validatePhoneField(company, "phone", "company.phone", country, issues);
  validatePhoneField(contact, "phone", "contact.phone", country, issues);

  if (
    typeof contact.timezone === "string" &&
    !timezones.has(contact.timezone)
  ) {
    issues.push({
      code: "INVALID_TIMEZONE",
      field: "contact.timezone",
      message: "Contact timezone must be a valid IANA timezone.",
    });
  }
  if (
    typeof contact.status === "string" &&
    !contactStatuses.has(contact.status)
  ) {
    issues.push({
      code: "INVALID_STATUS",
      field: "contact.status",
      message:
        "Contact status must be active, inactive, invalid, or do_not_contact.",
    });
  }
  return { issues, record: { company, contact } };
};
