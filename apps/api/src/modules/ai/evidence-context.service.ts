import type {
  CompanyRepository,
  ResearchRecordRepository,
  ResearchTenantScope,
} from "@outreach-iq/database";

import { AiRuntimeError } from "./ai.errors.js";

export interface EvidenceBackedFact {
  readonly confidence: number;
  readonly displayValue: string;
  readonly evidenceId: string;
  readonly evidenceType: string;
  readonly excerpt: string;
  readonly factId: string;
  readonly factType: string;
  readonly observedAt: string;
  readonly value: unknown;
}

export interface EvidenceContext {
  readonly company: {
    readonly domain: string | null;
    readonly id: string;
    readonly name: string;
  };
  readonly facts: readonly EvidenceBackedFact[];
}

export class EvidenceContextService {
  public constructor(
    private readonly records: ResearchRecordRepository,
    private readonly companies: CompanyRepository,
  ) {}

  public async load(
    scope: ResearchTenantScope,
    companyId: string,
    evidenceIds: readonly string[],
  ): Promise<EvidenceContext> {
    const company = await this.companies.findById(scope, companyId);
    if (company === null) {
      throw new AiRuntimeError(
        "AI_COMPANY_NOT_FOUND",
        "The company was not found in this tenant.",
        "validation",
        false,
      );
    }
    const uniqueEvidenceIds = [...new Set(evidenceIds)];
    const facts = await Promise.all(
      uniqueEvidenceIds.map(async (evidenceId) => {
        const evidence = await this.records.findEvidenceById(scope, evidenceId);
        if (evidence === null) {
          throw new AiRuntimeError(
            "AI_EVIDENCE_NOT_FOUND",
            "One or more evidence records were not found in this tenant.",
            "validation",
            false,
          );
        }
        const fact = await this.records.findFactById(scope, evidence.factId);
        if (fact === null || fact.companyId !== companyId) {
          throw new AiRuntimeError(
            "AI_EVIDENCE_COMPANY_MISMATCH",
            "Evidence must belong to the requested company.",
            "validation",
            false,
          );
        }
        return {
          confidence: Math.min(evidence.confidence, fact.confidence),
          displayValue: fact.displayValue,
          evidenceId: evidence.id,
          evidenceType: evidence.evidenceType,
          excerpt: evidence.excerpt.slice(0, 2_000),
          factId: fact.id,
          factType: fact.factType,
          observedAt: evidence.observedAt.toISOString(),
          value: fact.value,
        };
      }),
    );
    return {
      company: {
        domain: company.domain,
        id: company.id,
        name: company.name,
      },
      facts,
    };
  }
}
