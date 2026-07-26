import type {
  Company,
  Contact,
  DuplicateEvidence,
  DuplicateRule,
} from "@outreach-iq/database";

import type { NormalizedLeadRecord } from "./import.types.js";

export const defaultCompanyDuplicateRules: readonly DuplicateRule[] = [
  { enabled: true, field: "domain", mode: "exact", weight: 1 },
  { enabled: true, field: "linkedin_url", mode: "exact", weight: 0.95 },
  { enabled: true, field: "phone", mode: "exact", weight: 0.75 },
  { enabled: true, field: "company_name", mode: "fuzzy", weight: 0.7 },
];

export const defaultContactDuplicateRules: readonly DuplicateRule[] = [
  { enabled: true, field: "email", mode: "exact", weight: 1 },
  { enabled: true, field: "linkedin_url", mode: "exact", weight: 0.95 },
  { enabled: true, field: "phone", mode: "exact", weight: 0.8 },
];

const comparable = (value: string): string =>
  value
    .normalize("NFKC")
    .toLocaleLowerCase("en")
    .replace(/[^\p{L}\p{N}]+/gu, "");

const bigrams = (value: string): ReadonlySet<string> => {
  const normalized = comparable(value);
  if (normalized.length < 2) {
    return new Set([normalized]);
  }
  return new Set(
    Array.from({ length: normalized.length - 1 }, (_, index) =>
      normalized.slice(index, index + 2),
    ),
  );
};

export const similarity = (left: string, right: string): number => {
  const leftSet = bigrams(left);
  const rightSet = bigrams(right);
  if (leftSet.size === 0 && rightSet.size === 0) {
    return 1;
  }
  let intersection = 0;
  for (const token of leftSet) {
    if (rightSet.has(token)) {
      intersection += 1;
    }
  }
  return (2 * intersection) / (leftSet.size + rightSet.size);
};

const scorePair = (
  inputValue: string,
  candidateValue: string,
  rule: DuplicateRule,
): number =>
  rule.mode === "exact"
    ? Number(comparable(inputValue) === comparable(candidateValue))
    : similarity(inputValue, candidateValue);

const companyValue = (
  record: NormalizedLeadRecord,
  field: DuplicateRule["field"],
): string | null => {
  const key = {
    company_name: "name",
    domain: "domain",
    email: "",
    linkedin_url: "linkedinUrl",
    phone: "phone",
  }[field];
  const value = record.company[key];
  return typeof value === "string" ? value : null;
};

const candidateCompanyValue = (
  candidate: Company,
  field: DuplicateRule["field"],
): string | null =>
  ({
    company_name: candidate.name,
    domain: candidate.domain,
    email: null,
    linkedin_url: candidate.linkedinUrl,
    phone: candidate.phone,
  })[field];

const contactValue = (
  record: NormalizedLeadRecord,
  field: DuplicateRule["field"],
): string | null => {
  const key = {
    company_name: "",
    domain: "",
    email: "email",
    linkedin_url: "linkedinUrl",
    phone: "phone",
  }[field];
  const value = record.contact[key];
  return typeof value === "string" ? value : null;
};

const candidateContactValue = (
  candidate: Contact,
  field: DuplicateRule["field"],
): string | null =>
  ({
    company_name: null,
    domain: null,
    email: candidate.email,
    linkedin_url: candidate.linkedinUrl,
    phone: candidate.phone,
  })[field];

const calculateEvidence = (
  candidateId: string,
  entityType: "company" | "contact",
  pairs: readonly {
    readonly candidateValue: string | null;
    readonly inputValue: string | null;
    readonly rule: DuplicateRule;
  }[],
  threshold: number,
): DuplicateEvidence | null => {
  const fields = pairs.flatMap(({ candidateValue, inputValue, rule }) => {
    if (!rule.enabled || inputValue === null || candidateValue === null) {
      return [];
    }
    const score = scorePair(inputValue, candidateValue, rule);
    return score === 0
      ? []
      : [
          {
            field: rule.field,
            inputValue,
            matchedValue: candidateValue,
            score,
          },
        ];
  });
  const score = fields.reduce((highest, field) => {
    const rule = pairs.find((pair) => pair.rule.field === field.field)?.rule;
    return Math.max(highest, field.score * (rule?.weight ?? 0));
  }, 0);
  return score < threshold ? null : { candidateId, entityType, fields, score };
};

export const detectCompanyDuplicates = (
  record: NormalizedLeadRecord,
  candidates: readonly Company[],
  rules: readonly DuplicateRule[] = defaultCompanyDuplicateRules,
  threshold = 0.7,
): readonly DuplicateEvidence[] =>
  candidates.flatMap((candidate) => {
    const evidence = calculateEvidence(
      candidate.id,
      "company",
      rules.map((rule) => ({
        candidateValue: candidateCompanyValue(candidate, rule.field),
        inputValue: companyValue(record, rule.field),
        rule,
      })),
      threshold,
    );
    return evidence === null ? [] : [evidence];
  });

export const detectContactDuplicates = (
  record: NormalizedLeadRecord,
  candidates: readonly Contact[],
  rules: readonly DuplicateRule[] = defaultContactDuplicateRules,
  threshold = 0.8,
): readonly DuplicateEvidence[] =>
  candidates.flatMap((candidate) => {
    const evidence = calculateEvidence(
      candidate.id,
      "contact",
      rules.map((rule) => ({
        candidateValue: candidateContactValue(candidate, rule.field),
        inputValue: contactValue(record, rule.field),
        rule,
      })),
      threshold,
    );
    return evidence === null ? [] : [evidence];
  });
