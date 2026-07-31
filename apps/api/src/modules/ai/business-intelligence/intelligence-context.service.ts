import type {
  ContactRepository,
  ResearchTenantScope,
} from "@outreach-iq/database";

import { AiRuntimeError } from "../ai.errors.js";
import type {
  EvidenceContextService,
  EvidenceContext,
} from "../evidence-context.service.js";

export interface ContactIntelligenceContext {
  readonly fullName: string;
  readonly id: string;
  readonly jobTitle: string | null;
  readonly language: string | null;
  readonly timezone: string | null;
}

export interface BusinessIntelligenceContext {
  readonly contact: ContactIntelligenceContext | null;
  readonly evidence: EvidenceContext;
}

export class BusinessIntelligenceContextService {
  public constructor(
    private readonly evidence: EvidenceContextService,
    private readonly contacts: ContactRepository,
  ) {}

  public async load(
    scope: ResearchTenantScope,
    companyId: string,
    evidenceIds: readonly string[],
    contactId: string | null,
  ): Promise<BusinessIntelligenceContext> {
    const evidence = await this.evidence.load(scope, companyId, evidenceIds);
    if (contactId === null) return { contact: null, evidence };
    const contact = await this.contacts.findById(scope, contactId);
    if (contact === null || contact.companyId !== companyId) {
      throw new AiRuntimeError(
        "AI_CONTACT_COMPANY_MISMATCH",
        "The contact was not found for the requested company in this tenant.",
        "validation",
        false,
      );
    }
    return {
      contact: {
        fullName: contact.fullName,
        id: contact.id,
        jobTitle: contact.jobTitle,
        language: contact.language,
        timezone: contact.timezone,
      },
      evidence,
    };
  }
}
