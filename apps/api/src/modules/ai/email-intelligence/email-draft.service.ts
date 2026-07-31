import {
  type AiArtifactRepository,
  type AiArtifactReviewDecision,
  type AiArtifactReviewRepository,
  type AiTenantScope,
  type EmailDraft,
  type EmailDraftRepositories,
  type EmailDraftStatus,
  type EmailDraftUnitOfWork,
  type EmailDraftListQuery,
  type EmailDraftVersion,
} from "@outreach-iq/database";

import { ApplicationError } from "../../../shared/errors/application-error.js";
import type {
  AuthenticatedRequestContext,
  RequestMetadata,
} from "../../authentication/authentication.types.js";
import type { AiAuditService } from "../ai-audit.service.js";
import {
  deliverabilityReviewOutputSchema,
  factVerificationOutputSchema,
  qualityReviewOutputSchema,
} from "./email-intelligence.schemas.js";

const MINIMUM_QUALITY_SCORE = 70;
const MINIMUM_DELIVERABILITY_SCORE = 70;

const toScope = (context: AuthenticatedRequestContext): AiTenantScope => ({
  organizationId: context.organization.id,
  workspaceId: context.workspace.id,
});

const transitionRules: Readonly<
  Record<
    "approve" | "archive" | "reject" | "review",
    {
      readonly action:
        "approved" | "archived" | "rejected" | "submitted_for_review";
      readonly allowed: readonly EmailDraftStatus[];
      readonly target: EmailDraftStatus;
    }
  >
> = {
  approve: {
    action: "approved",
    allowed: ["in_review"],
    target: "approved",
  },
  archive: {
    action: "archived",
    allowed: ["draft", "in_review", "approved", "rejected"],
    target: "archived",
  },
  reject: {
    action: "rejected",
    allowed: ["in_review"],
    target: "rejected",
  },
  review: {
    action: "submitted_for_review",
    allowed: ["draft", "rejected"],
    target: "in_review",
  },
};

export class EmailDraftService {
  public constructor(
    private readonly drafts: EmailDraftRepositories,
    private readonly artifacts: AiArtifactRepository,
    private readonly artifactReviews: AiArtifactReviewRepository,
    private readonly unitOfWork: EmailDraftUnitOfWork,
    private readonly audit: AiAuditService,
  ) {}

  public list(
    query: EmailDraftListQuery,
    context: AuthenticatedRequestContext,
  ) {
    return this.drafts.drafts.list(toScope(context), query);
  }

  public async findById(id: string, context: AuthenticatedRequestContext) {
    const scope = toScope(context);
    const draft = await this.drafts.drafts.findById(scope, id);
    if (draft === null) return null;
    const versions = await this.drafts.versions.list(scope, draft.id);
    const current = versions.find(
      ({ versionNumber }) => versionNumber === draft.currentVersionNumber,
    );
    return {
      ...draft,
      currentVersion:
        current === undefined
          ? null
          : await this.decorateVersion(scope, current.id, current),
      lifecycle: await this.drafts.lifecycle.list(scope, draft.id),
      versions,
    };
  }

  public async findVersion(
    id: string,
    versionNumber: number,
    context: AuthenticatedRequestContext,
  ) {
    const scope = toScope(context);
    const draft = await this.drafts.drafts.findById(scope, id);
    if (draft === null) return null;
    const version = await this.drafts.versions.findByNumber(
      scope,
      id,
      versionNumber,
    );
    return version === null
      ? null
      : this.decorateVersion(scope, version.id, version);
  }

  public async reviewArtifact(
    artifactId: string,
    decision: AiArtifactReviewDecision,
    notes: string | null,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ) {
    const scope = toScope(context);
    const artifact = await this.artifacts.findById(scope, artifactId);
    if (artifact === null || artifact.artifactType !== "outreach_strategy") {
      throw new ApplicationError(
        "OUTREACH_STRATEGY_NOT_FOUND",
        "The outreach strategy was not found.",
        404,
      );
    }
    const review = await this.artifactReviews.append({
      ...scope,
      artifactId,
      decision,
      notes,
      reviewerUserId: context.user.id,
    });
    await this.audit.record(
      {
        action: `ai.artifact.${decision}`,
        entityId: artifactId,
        entityType: "ai_artifact",
        metadata: { reviewId: review.id },
      },
      context,
      request,
    );
    return review;
  }

  public async transition(
    draftId: string,
    transition: keyof typeof transitionRules,
    expectedVersion: number,
    notes: string | null,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<EmailDraft> {
    const scope = toScope(context);
    const rule = transitionRules[transition];
    const updated = await this.unitOfWork.execute(
      scope,
      async ({ ai, emailDrafts }) => {
        const draft = await emailDrafts.drafts.findById(scope, draftId);
        if (draft === null) {
          throw new ApplicationError(
            "EMAIL_DRAFT_NOT_FOUND",
            "The email draft was not found.",
            404,
          );
        }
        if (draft.version !== expectedVersion) {
          throw new ApplicationError(
            "EMAIL_DRAFT_CONFLICT",
            "The draft changed. Reload it before applying this action.",
            409,
          );
        }
        if (!rule.allowed.includes(draft.status)) {
          throw new ApplicationError(
            "EMAIL_DRAFT_TRANSITION_INVALID",
            `A ${draft.status} draft cannot transition to ${rule.target}.`,
            409,
          );
        }
        const version = await emailDrafts.versions.findByNumber(
          scope,
          draft.id,
          draft.currentVersionNumber,
        );
        if (version === null) {
          throw new ApplicationError(
            "EMAIL_DRAFT_VERSION_NOT_FOUND",
            "The current immutable draft version was not found.",
            409,
          );
        }
        if (transition === "approve") {
          await this.assertApprovalGates(
            scope,
            version.id,
            emailDrafts,
            ai.artifacts,
          );
        }
        const next = await emailDrafts.drafts.updateState(
          scope,
          draft.id,
          draft.version,
          { status: rule.target },
        );
        await emailDrafts.lifecycle.append({
          ...scope,
          action: rule.action,
          actorUserId: context.user.id,
          draftId: draft.id,
          draftVersionId: version.id,
          fromStatus: draft.status,
          notes,
          toStatus: rule.target,
        });
        return next;
      },
      { isolationLevel: "Serializable" },
    );
    await this.audit.record(
      {
        action: `email_draft.${rule.action}`,
        entityId: draftId,
        entityType: "email_draft",
        metadata: { status: updated.status },
      },
      context,
      request,
    );
    return updated;
  }

  private async decorateVersion(
    scope: AiTenantScope,
    draftVersionId: string,
    version: EmailDraftVersion,
  ) {
    const [artifactLinks, evidence, prompts] = await Promise.all([
      this.drafts.versions.listArtifacts(scope, draftVersionId),
      this.drafts.versions.listEvidence(scope, draftVersionId),
      this.drafts.versions.listPrompts(scope, draftVersionId),
    ]);
    const artifacts = await this.artifacts.findByIds(
      scope,
      artifactLinks.map(({ artifactId }) => artifactId),
    );
    const artifactsById = new Map(
      artifacts.map((artifact) => [artifact.id, artifact]),
    );
    return {
      ...version,
      artifacts: artifactLinks.map((link) => ({
        ...link,
        artifact: artifactsById.get(link.artifactId) ?? null,
      })),
      evidenceIds: evidence.map(({ evidenceId }) => evidenceId),
      prompts,
    };
  }

  private async assertApprovalGates(
    scope: AiTenantScope,
    draftVersionId: string,
    repositories: EmailDraftRepositories,
    artifactsRepository: AiArtifactRepository,
  ): Promise<void> {
    const links = await repositories.versions.listArtifacts(
      scope,
      draftVersionId,
    );
    const artifacts = await artifactsRepository.findByIds(
      scope,
      links.map(({ artifactId }) => artifactId),
    );
    const outputByRole = new Map(
      links.map((link) => [
        link.role,
        artifacts.find(({ id }) => id === link.artifactId)?.output,
      ]),
    );
    const verification = factVerificationOutputSchema.safeParse(
      outputByRole.get("verification"),
    );
    const deliverability = deliverabilityReviewOutputSchema.safeParse(
      outputByRole.get("deliverability"),
    );
    const quality = qualityReviewOutputSchema.safeParse(
      outputByRole.get("quality"),
    );
    const approved =
      verification.success &&
      verification.data.verified &&
      verification.data.unsupportedStatements.length === 0 &&
      deliverability.success &&
      deliverability.data.deliverabilityScore >= MINIMUM_DELIVERABILITY_SCORE &&
      deliverability.data.spamRisk !== "high" &&
      quality.success &&
      quality.data.readyForReview &&
      quality.data.finalQualityScore >= MINIMUM_QUALITY_SCORE &&
      quality.data.hallucinationRisk !== "high";
    if (!approved) {
      throw new ApplicationError(
        "EMAIL_DRAFT_QUALITY_GATE_FAILED",
        "The current draft version does not satisfy approval quality gates.",
        422,
      );
    }
  }
}
