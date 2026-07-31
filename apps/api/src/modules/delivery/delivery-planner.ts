import type {
  AiArtifact,
  EmailDraftVersion,
  EmailDraftVersionArtifact,
} from "@outreach-iq/database";

import { ApplicationError } from "../../shared/errors/application-error.js";
import {
  deliverabilityReviewOutputSchema,
  emailBodyOutputSchema,
  factVerificationOutputSchema,
  qualityReviewOutputSchema,
  subjectLineOutputSchema,
} from "../ai/email-intelligence/email-intelligence.schemas.js";

const MINIMUM_QUALITY_SCORE = 70;
const MINIMUM_DELIVERABILITY_SCORE = 70;

export interface ResolvedApprovedDraftContent {
  readonly body: string;
  readonly subject: string;
}

const requireArtifactOutput = (
  role: EmailDraftVersionArtifact["role"],
  links: readonly EmailDraftVersionArtifact[],
  artifacts: readonly AiArtifact[],
): AiArtifact["output"] => {
  const artifactId = links.find((link) => link.role === role)?.artifactId;
  const artifact = artifacts.find(({ id }) => id === artifactId);
  if (artifact === undefined) {
    throw new ApplicationError(
      "DELIVERY_DRAFT_ARTIFACT_MISSING",
      `The approved draft is missing its ${role} artifact.`,
      409,
    );
  }
  return artifact.output;
};

export class DeliveryPlanner {
  public resolveApprovedContent(
    version: EmailDraftVersion,
    links: readonly EmailDraftVersionArtifact[],
    artifacts: readonly AiArtifact[],
  ): ResolvedApprovedDraftContent {
    const subjects = subjectLineOutputSchema.parse(
      requireArtifactOutput("subject", links, artifacts),
    );
    const selectedSubject = subjects.candidates.find(
      ({ rank }) => rank === version.selectedSubjectRank,
    );
    if (selectedSubject === undefined) {
      throw new ApplicationError(
        "DELIVERY_SELECTED_SUBJECT_MISSING",
        "The approved subject selection no longer resolves.",
        409,
      );
    }

    const email = emailBodyOutputSchema.parse(
      requireArtifactOutput("email", links, artifacts),
    );
    const verification = factVerificationOutputSchema.parse(
      requireArtifactOutput("verification", links, artifacts),
    );
    const deliverability = deliverabilityReviewOutputSchema.parse(
      requireArtifactOutput("deliverability", links, artifacts),
    );
    const quality = qualityReviewOutputSchema.parse(
      requireArtifactOutput("quality", links, artifacts),
    );
    if (
      !verification.verified ||
      verification.unsupportedStatements.length > 0 ||
      !quality.readyForReview ||
      quality.finalQualityScore < MINIMUM_QUALITY_SCORE ||
      quality.hallucinationRisk === "high" ||
      deliverability.deliverabilityScore < MINIMUM_DELIVERABILITY_SCORE ||
      deliverability.spamRisk === "high"
    ) {
      throw new ApplicationError(
        "DELIVERY_DRAFT_QUALITY_GATE_FAILED",
        "The approved draft no longer satisfies delivery quality gates.",
        422,
      );
    }

    return {
      body: [
        email.opening.text,
        email.context.text,
        email.opportunity.text,
        email.value.text,
        email.cta.text,
        email.closing.text,
      ].join("\n\n"),
      subject: selectedSubject.text,
    };
  }
}
