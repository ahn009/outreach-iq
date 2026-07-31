import type { ContactRepository } from "@outreach-iq/database";
import { describe, expect, it, vi } from "vitest";

import { BusinessIntelligenceContextService } from "../src/modules/ai/business-intelligence/intelligence-context.service.js";
import type { EvidenceContextService } from "../src/modules/ai/evidence-context.service.js";

const scope = {
  organizationId: "70000000-0000-4000-8000-000000000001",
  workspaceId: "70000000-0000-4000-8000-000000000002",
};
const companyId = "70000000-0000-4000-8000-000000000003";
const contactId = "70000000-0000-4000-8000-000000000004";
const evidenceId = "70000000-0000-4000-8000-000000000005";
const evidenceContext = {
  company: { domain: "example.com", id: companyId, name: "Example" },
  facts: [],
};

describe("business intelligence context", () => {
  it("loads company evidence without querying a contact when none is required", async () => {
    const contacts = { findById: vi.fn() };
    const service = new BusinessIntelligenceContextService(
      {
        load: vi.fn().mockResolvedValue(evidenceContext),
      } as unknown as EvidenceContextService,
      contacts as unknown as ContactRepository,
    );
    await expect(
      service.load(scope, companyId, [evidenceId], null),
    ).resolves.toEqual({ contact: null, evidence: evidenceContext });
    expect(contacts.findById).not.toHaveBeenCalled();
  });

  it("returns a bounded contact context for a contact in the company", async () => {
    const service = new BusinessIntelligenceContextService(
      {
        load: vi.fn().mockResolvedValue(evidenceContext),
      } as unknown as EvidenceContextService,
      {
        findById: vi.fn().mockResolvedValue({
          companyId,
          email: "private@example.com",
          fullName: "Taylor Example",
          id: contactId,
          jobTitle: "Founder",
          language: "en",
          notes: "Never expose this field.",
          timezone: "Asia/Dubai",
        }),
      } as unknown as ContactRepository,
    );
    await expect(
      service.load(scope, companyId, [evidenceId], contactId),
    ).resolves.toEqual({
      contact: {
        fullName: "Taylor Example",
        id: contactId,
        jobTitle: "Founder",
        language: "en",
        timezone: "Asia/Dubai",
      },
      evidence: evidenceContext,
    });
  });

  it("rejects cross-company and missing contacts", async () => {
    const service = new BusinessIntelligenceContextService(
      {
        load: vi.fn().mockResolvedValue(evidenceContext),
      } as unknown as EvidenceContextService,
      {
        findById: vi.fn().mockResolvedValue({
          companyId: "70000000-0000-4000-8000-000000000099",
          id: contactId,
        }),
      } as unknown as ContactRepository,
    );
    await expect(
      service.load(scope, companyId, [evidenceId], contactId),
    ).rejects.toMatchObject({ code: "AI_CONTACT_COMPANY_MISMATCH" });
  });
});
