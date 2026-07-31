import {
  aiArtifactSchema,
  emailDraftVersionArtifactSchema,
  emailDraftVersionSchema,
} from "@outreach-iq/database";
import { describe, expect, it } from "vitest";

import { CredentialVault } from "../src/modules/delivery/credential-vault.js";
import { DeliveryMessageBuilder } from "../src/modules/delivery/delivery-message-builder.js";
import { DeliveryPlanner } from "../src/modules/delivery/delivery-planner.js";
import { DeliveryScheduler } from "../src/modules/delivery/delivery-scheduler.js";
import { DeliveryStateMachine } from "../src/modules/delivery/delivery-state-machine.js";
import { RecipientHasher } from "../src/modules/delivery/recipient-hasher.js";

const encodedKey = Buffer.alloc(32, 7).toString("base64");

describe("delivery safety core", () => {
  it("encrypts credentials with authenticated context and supports key versions", () => {
    const vault = new CredentialVault({
      activeKeyVersion: 2,
      encodedKeys: `1:${Buffer.alloc(32, 3).toString("base64")},2:${encodedKey}`,
    });
    const encrypted = vault.encrypt("refresh-token", "sender:identity-id");
    expect(encrypted).not.toMatchObject({ ciphertext: "refresh-token" });
    expect(encrypted.keyVersion).toBe(2);
    expect(vault.decrypt(encrypted, "sender:identity-id")).toBe(
      "refresh-token",
    );
    expect(() => vault.encrypt("", "sender:identity-id")).toThrow(
      /empty credentials/i,
    );
    expect(() => vault.decrypt(encrypted, "sender:other")).toThrow(
      /authentication failed/i,
    );
    expect(
      () =>
        new CredentialVault({
          activeKeyVersion: 1,
          encodedKeys: "invalid-entry",
        }),
    ).toThrow(/version:base64-key/i);
    expect(
      () =>
        new CredentialVault({
          activeKeyVersion: 1,
          encodedKeys: "1:c2hvcnQ=",
        }),
    ).toThrow(/32 bytes/i);
    expect(
      () =>
        new CredentialVault({
          activeKeyVersion: 2,
          encodedKeys: `1:${encodedKey}`,
        }),
    ).toThrow(/absent/i);
    expect(
      () =>
        new CredentialVault({
          activeKeyVersion: 1,
          encodedKeys: `0:${encodedKey}`,
        }),
    ).toThrow(/positive integers/i);
    expect(
      () =>
        new CredentialVault({
          activeKeyVersion: 1,
          encodedKeys: `1:${encodedKey},1:${encodedKey}`,
        }),
    ).toThrow(/duplicate/i);
  });

  it("normalizes HMAC suppression digests and enforces state transitions", () => {
    const hasher = new RecipientHasher("x".repeat(32));
    expect(hasher.hash("Person@Example.test")).toBe(
      hasher.hash("person@example.test"),
    );
    expect(hasher.hash("person@example.test")).not.toBe(
      hasher.hash("other@example.test"),
    );
    const stateMachine = new DeliveryStateMachine();
    expect(() =>
      stateMachine.assertTransition("pending", "queued"),
    ).not.toThrow();
    expect(() => stateMachine.assertTransition("pending", "sent")).toThrow(
      /cannot transition/i,
    );
    expect(stateMachine.isTerminal("failed")).toBe(true);
  });

  it("resolves DST-safe business hours and bounded randomized delay", () => {
    const now = new Date("2026-03-08T12:00:00.000Z");
    const scheduler = new DeliveryScheduler(
      () => now,
      (minimum, maximum) => {
        expect({ maximum, minimum }).toEqual({ maximum: 61, minimum: 60 });
        return 60;
      },
    );
    const resolved = scheduler.resolve({
      businessHours: {
        endHour: 17,
        startHour: 9,
        weekdays: [1, 2, 3, 4, 5],
      },
      mode: "business_hours",
      randomDelay: { maximumSeconds: 60, minimumSeconds: 60 },
      timezone: "America/New_York",
    });
    expect(resolved.scheduledFor.toISOString()).toBe(
      "2026-03-09T13:00:00.000Z",
    );
    expect(() =>
      scheduler.resolve({
        mode: "scheduled",
        requestedFor: new Date("2026-03-07T12:00:00.000Z"),
        timezone: "America/New_York",
      }),
    ).toThrow(/past/i);
  });

  it("builds escaped immutable content and rejects header injection", () => {
    const builder = new DeliveryMessageBuilder();
    const message = builder.build({
      compliance: {
        companyName: "Outreach & IQ",
        postalAddress: "1 <Test> Street",
        unsubscribeText: "You may unsubscribe.",
      },
      content: {
        body: "Hello <Rae>\n\nA short note.",
        subject: "A quick question",
      },
      deliveryId: "5f16b321-2918-4455-9a3b-7712016a50ab",
      recipientEmail: "rae@example.test",
      recipientName: "Rae",
      senderEmail: "sender@example.test",
      signature: "Regards,\nSender",
      unsubscribeUrl: "https://app.example.test/unsubscribe/token",
    });
    expect(message.bodyHtml).toContain("&lt;Rae&gt;");
    expect(message.bodyHtml).toContain("Outreach &amp; IQ");
    expect(message.stableMessageId).toBe(
      "<5f16b321-2918-4455-9a3b-7712016a50ab@example.test>",
    );
    expect(message.contentHash).toMatch(/^[0-9a-f]{64}$/u);
    expect(() =>
      builder.build({
        compliance: {
          companyName: "Company",
          postalAddress: "Address",
          unsubscribeText: "Unsubscribe",
        },
        content: { body: "Body", subject: "Safe\r\nBcc: victim@example.test" },
        deliveryId: crypto.randomUUID(),
        recipientEmail: "rae@example.test",
        recipientName: null,
        senderEmail: "sender@example.test",
        signature: null,
        unsubscribeUrl: "https://app.example.test/unsubscribe/token",
      }),
    ).toThrow();
  });
});

describe("approved draft content resolver", () => {
  it("selects the approved subject and enforces delivery quality gates", () => {
    const scope = {
      organizationId: crypto.randomUUID(),
      workspaceId: crypto.randomUUID(),
    };
    const companyId = crypto.randomUUID();
    const contactId = crypto.randomUUID();
    const executionId = crypto.randomUUID();
    const promptVersionId = crypto.randomUUID();
    const createdAt = new Date();
    const artifact = (
      artifactType:
        | "subject_lines"
        | "email_body"
        | "fact_verification"
        | "deliverability_review"
        | "quality_review",
      output: unknown,
    ) =>
      aiArtifactSchema.parse({
        ...scope,
        agentName: `test-${artifactType.replaceAll("_", "-")}`,
        agentVersion: "1.0.0",
        artifactType,
        cachedInputTokens: 0,
        companyId,
        completionTokens: 1,
        contactId,
        createdAt,
        estimatedCost: 0,
        executionId,
        fallback: false,
        id: crypto.randomUUID(),
        input: {},
        latencyMs: 1,
        model: "test",
        output,
        promptTokens: 1,
        promptVersionId,
        provider: "openai",
        reasoningTokens: 0,
        totalTokens: 2,
      });
    const artifacts = [
      artifact("subject_lines", {
        candidates: [
          {
            estimatedCuriosity: 0.7,
            estimatedProfessionalism: 0.9,
            evidenceIds: [],
            personalizationType: "company",
            rank: 1,
            spamRisk: 0.1,
            style: "direct",
            text: "Selected subject",
          },
          {
            estimatedCuriosity: 0.5,
            estimatedProfessionalism: 0.8,
            evidenceIds: [],
            personalizationType: "none",
            rank: 2,
            spamRisk: 0.1,
            style: "neutral",
            text: "Other subject",
          },
          {
            estimatedCuriosity: 0.4,
            estimatedProfessionalism: 0.7,
            evidenceIds: [],
            personalizationType: "none",
            rank: 3,
            spamRisk: 0.1,
            style: "neutral",
            text: "Third subject",
          },
        ],
      }),
      artifact("email_body", {
        closing: { evidenceIds: [], text: "Regards" },
        context: { evidenceIds: [], text: "Context" },
        cta: { evidenceIds: [], text: "Open to a reply?" },
        opening: { evidenceIds: [], text: "Hello Rae" },
        opportunity: { evidenceIds: [], text: "Opportunity" },
        value: { evidenceIds: [], text: "Value" },
      }),
      artifact("fact_verification", {
        results: [
          {
            evidenceIds: [],
            factual: false,
            reason: "No factual claim.",
            sentence: "Hello Rae",
            supported: true,
          },
        ],
        unsupportedStatements: [],
        verified: true,
      }),
      artifact("deliverability_review", {
        ctaAggressiveness: "soft",
        deliverabilityScore: 90,
        excessiveCapitalization: false,
        improvements: [],
        linkCount: 0,
        promotionalLanguage: [],
        readingDifficulty: "easy",
        spamRisk: "low",
        spamTriggerWords: [],
      }),
      artifact("quality_review", {
        evidenceCoverage: 90,
        finalQualityScore: 90,
        grammar: 90,
        hallucinationRisk: "low",
        improvementRecommendations: [],
        personalizationQuality: 90,
        persuasiveness: 80,
        professionalism: 90,
        readability: 90,
        readyForReview: true,
        toneConsistency: 90,
      }),
    ];
    const roleFor = (
      artifactType: (typeof artifacts)[number]["artifactType"],
    ) => {
      switch (artifactType) {
        case "deliverability_review":
          return "deliverability";
        case "email_body":
          return "email";
        case "fact_verification":
          return "verification";
        case "quality_review":
          return "quality";
        case "subject_lines":
          return "subject";
        default:
          throw new Error(`Unexpected test artifact type: ${artifactType}`);
      }
    };
    const draftVersionId = crypto.randomUUID();
    const links = artifacts.map((item) =>
      emailDraftVersionArtifactSchema.parse({
        ...scope,
        artifactId: item.id,
        createdAt,
        draftVersionId,
        id: crypto.randomUUID(),
        role: roleFor(item.artifactType),
      }),
    );
    const version = emailDraftVersionSchema.parse({
      ...scope,
      cachedInputTokens: 0,
      completionTokens: 1,
      createdAt,
      draftId: crypto.randomUUID(),
      estimatedCost: 0,
      id: draftVersionId,
      promptTokens: 1,
      reasoningTokens: 0,
      selectedCtaRank: 1,
      selectedOpeningRank: 1,
      selectedSubjectRank: 1,
      totalLatencyMs: 1,
      totalTokens: 2,
      versionNumber: 1,
    });
    const content = new DeliveryPlanner().resolveApprovedContent(
      version,
      links,
      artifacts,
    );
    expect(content.subject).toBe("Selected subject");
    expect(content.body).toContain("Opportunity");
  });
});
