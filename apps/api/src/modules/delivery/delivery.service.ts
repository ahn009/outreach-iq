import { createHash, randomBytes, randomUUID } from "node:crypto";

import type {
  AiJsonObject,
  AiTenantScope,
  Delivery,
  DeliveryListQuery,
  DeliveryRepositories,
  DeliveryScheduleMode,
  DeliveryUnitOfWork,
} from "@outreach-iq/database";

import { ApplicationError } from "../../shared/errors/application-error.js";
import type {
  AuthenticatedRequestContext,
  RequestMetadata,
} from "../authentication/authentication.types.js";
import type { ComplianceValidator } from "./compliance-validator.js";
import type { DeliveryAuditService } from "./delivery-audit.service.js";
import type { DeliveryMessageBuilder } from "./delivery-message-builder.js";
import type { DeliveryPlanner } from "./delivery-planner.js";
import type {
  BusinessHoursPolicy,
  DeliveryScheduler,
  RandomDelayPolicy,
} from "./delivery-scheduler.js";
import type { DeliveryStateMachine } from "./delivery-state-machine.js";
import type { RecipientHasher } from "./recipient-hasher.js";
import type { SuppressionService } from "./suppression.service.js";

export interface PlanDeliveryInput {
  readonly businessHours?: BusinessHoursPolicy;
  readonly draftId: string;
  readonly idempotencyKey: string;
  readonly mode: DeliveryScheduleMode;
  readonly randomDelay?: RandomDelayPolicy;
  readonly requestedFor?: Date;
  readonly senderIdentityId: string;
  readonly timezone: string;
}

const toScope = (context: AuthenticatedRequestContext): AiTenantScope => ({
  organizationId: context.organization.id,
  workspaceId: context.workspace.id,
});

const createRequestHash = (input: PlanDeliveryInput): string =>
  createHash("sha256")
    .update(
      JSON.stringify({
        businessHours: input.businessHours ?? null,
        draftId: input.draftId,
        mode: input.mode,
        randomDelay: input.randomDelay ?? null,
        requestedFor: input.requestedFor?.toISOString() ?? null,
        senderIdentityId: input.senderIdentityId,
        timezone: input.timezone,
      }),
      "utf8",
    )
    .digest("hex");

const isUniqueConstraintError = (
  error: unknown,
): error is { readonly code: "P2002" } =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "P2002";

export class DeliveryService {
  public constructor(
    private readonly repositories: DeliveryRepositories,
    private readonly unitOfWork: DeliveryUnitOfWork,
    private readonly scheduler: DeliveryScheduler,
    private readonly compliance: ComplianceValidator,
    private readonly suppressions: SuppressionService,
    private readonly planner: DeliveryPlanner,
    private readonly messageBuilder: DeliveryMessageBuilder,
    private readonly stateMachine: DeliveryStateMachine,
    private readonly recipientHasher: RecipientHasher,
    private readonly audit: DeliveryAuditService,
    private readonly publicUrl: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  public async plan(
    input: PlanDeliveryInput,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<Delivery> {
    const scope = toScope(context);
    const requestHash = createRequestHash(input);
    const replay = await this.findIdempotentReplay(
      scope,
      input.idempotencyKey,
      requestHash,
    );
    if (replay !== null) {
      return replay;
    }
    const schedule = this.scheduler.resolve({
      ...(input.businessHours === undefined
        ? {}
        : { businessHours: input.businessHours }),
      mode: input.mode,
      ...(input.randomDelay === undefined
        ? {}
        : { randomDelay: input.randomDelay }),
      ...(input.requestedFor === undefined
        ? {}
        : { requestedFor: input.requestedFor }),
      timezone: input.timezone,
    });
    const deliveryId = randomUUID();
    const unsubscribeToken = randomBytes(32).toString("base64url");
    const unsubscribeTokenHash = createHash("sha256")
      .update(unsubscribeToken, "utf8")
      .digest("hex");

    let created: Delivery;
    try {
      created = await this.unitOfWork.execute(
        scope,
        async ({ ai, delivery, emailDrafts, leads }) => {
          const existing = await delivery.deliveries.findByIdempotencyKey(
            scope,
            input.idempotencyKey,
          );
          if (existing !== null) {
            this.assertMatchingReplay(existing, requestHash);
            return existing;
          }
          const draft = await emailDrafts.drafts.findById(scope, input.draftId);
          if (draft === null) {
            throw new ApplicationError(
              "DELIVERY_DRAFT_NOT_FOUND",
              "The approved draft was not found.",
              404,
            );
          }
          const version = await emailDrafts.versions.findByNumber(
            scope,
            draft.id,
            draft.currentVersionNumber,
          );
          if (version === null) {
            throw new ApplicationError(
              "DELIVERY_DRAFT_VERSION_NOT_FOUND",
              "The current immutable draft version was not found.",
              409,
            );
          }
          const [contact, sender, profile, links] = await Promise.all([
            leads.contacts.findById(scope, draft.contactId),
            delivery.senderIdentities.findById(scope, input.senderIdentityId),
            delivery.compliance.find(scope),
            emailDrafts.versions.listArtifacts(scope, version.id),
          ]);
          if (contact === null) {
            throw new ApplicationError(
              "DELIVERY_CONTACT_NOT_FOUND",
              "The approved draft contact was not found.",
              404,
            );
          }
          const allowed = this.compliance.validate({
            contact,
            draft,
            draftVersion: version,
            profile,
            sender,
          });
          await this.suppressions.assertAllowed(
            scope,
            allowed.recipientEmail,
            delivery.suppressions,
          );
          const artifacts = await ai.artifacts.findByIds(
            scope,
            links.map(({ artifactId }) => artifactId),
          );
          const content = this.planner.resolveApprovedContent(
            version,
            links,
            artifacts,
          );
          const aggregate = await delivery.deliveries.create({
            ...scope,
            contactId: contact.id,
            correlationId: request.correlationId,
            createdByUserId: context.user.id,
            draftId: draft.id,
            draftVersionId: version.id,
            id: deliveryId,
            idempotencyKey: input.idempotencyKey,
            provider: allowed.sender.provider,
            requestHash,
            scheduledFor: schedule.scheduledFor,
            scheduleMode: schedule.mode,
            schedulePolicy: schedule.policy as AiJsonObject,
            scheduleTimezone: schedule.timezone,
            senderIdentityId: allowed.sender.id,
          });
          const unsubscribeUrl = new URL(
            `unsubscribe/${unsubscribeToken}`,
            this.publicUrl.endsWith("/")
              ? this.publicUrl
              : `${this.publicUrl}/`,
          ).toString();
          const message = this.messageBuilder.build({
            compliance: allowed.profile,
            content,
            deliveryId: aggregate.id,
            recipientEmail: allowed.recipientEmail,
            recipientName: contact.fullName,
            senderEmail: allowed.sender.normalizedEmail,
            signature: allowed.sender.signature,
            unsubscribeUrl,
          });
          await delivery.messages.create({
            ...scope,
            ...message,
            deliveryId: aggregate.id,
            unsubscribeTokenHash,
            unsubscribeUrl,
          });
          await delivery.events.append({
            ...scope,
            actorUserId: context.user.id,
            deliveryId: aggregate.id,
            fromStatus: null,
            metadata: {
              draftVersionId: version.id,
              scheduleMode: schedule.mode,
            },
            occurredAt: this.now(),
            reason: null,
            reasonCode: "planned",
            toStatus: "pending",
          });
          await delivery.outbox.create({
            ...scope,
            availableAt: this.now(),
            deliveryId: aggregate.id,
            eventType: "delivery.enqueue.1",
            payload: {
              correlationId: request.correlationId,
              deliveryId: aggregate.id,
              organizationId: scope.organizationId,
              schemaVersion: 1,
              scheduledFor: aggregate.scheduledFor.toISOString(),
              workspaceId: scope.workspaceId,
            },
          });
          return aggregate;
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error: unknown) {
      if (isUniqueConstraintError(error)) {
        const concurrentReplay = await this.findIdempotentReplay(
          scope,
          input.idempotencyKey,
          requestHash,
        );
        if (concurrentReplay !== null) {
          return concurrentReplay;
        }
      }
      throw error;
    }
    await this.audit.record(
      {
        action: "delivery.planned",
        entityId: created.id,
        entityType: "delivery",
        metadata: {
          draftId: created.draftId,
          scheduledFor: created.scheduledFor.toISOString(),
          senderIdentityId: created.senderIdentityId,
        },
      },
      context,
      request,
    );
    return created;
  }

  public list(query: DeliveryListQuery, context: AuthenticatedRequestContext) {
    return this.repositories.deliveries.list(toScope(context), query);
  }

  public async findById(id: string, context: AuthenticatedRequestContext) {
    const scope = toScope(context);
    const aggregate = await this.repositories.deliveries.findById(scope, id);
    if (aggregate === null) {
      return null;
    }
    const [message, events, attempts] = await Promise.all([
      this.repositories.messages.findByDeliveryId(scope, id),
      this.repositories.events.list(scope, id),
      this.repositories.attempts.list(scope, id),
    ]);
    return { ...aggregate, attempts, events, message };
  }

  public async cancel(
    id: string,
    expectedVersion: number,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<Delivery> {
    const scope = toScope(context);
    const updated = await this.unitOfWork.execute(
      scope,
      async ({ delivery }) => {
        const aggregate = await delivery.deliveries.findById(scope, id);
        if (aggregate === null) {
          throw new ApplicationError(
            "DELIVERY_NOT_FOUND",
            "The delivery was not found.",
            404,
          );
        }
        if (aggregate.version !== expectedVersion) {
          throw new ApplicationError(
            "DELIVERY_CONFLICT",
            "The delivery changed. Reload it before cancelling.",
            409,
          );
        }
        this.stateMachine.assertTransition(aggregate.status, "cancelled");
        const cancelled = await delivery.deliveries.updateProjection(
          scope,
          id,
          expectedVersion,
          { cancelledAt: this.now(), status: "cancelled" },
        );
        await delivery.events.append({
          ...scope,
          actorUserId: context.user.id,
          deliveryId: id,
          fromStatus: aggregate.status,
          metadata: {},
          occurredAt: this.now(),
          reason: "Cancelled by a workspace user.",
          reasonCode: "user_cancelled",
          toStatus: "cancelled",
        });
        await delivery.outbox.create({
          ...scope,
          availableAt: this.now(),
          deliveryId: id,
          eventType: `delivery.cancel.${cancelled.version}`,
          payload: {
            correlationId: request.correlationId,
            deliveryId: id,
            organizationId: scope.organizationId,
            schemaVersion: 1,
            workspaceId: scope.workspaceId,
          },
        });
        return cancelled;
      },
      { isolationLevel: "Serializable" },
    );
    await this.audit.record(
      {
        action: "delivery.cancelled",
        entityId: id,
        entityType: "delivery",
      },
      context,
      request,
    );
    return updated;
  }

  private async findIdempotentReplay(
    scope: AiTenantScope,
    idempotencyKey: string,
    requestHash: string,
  ): Promise<Delivery | null> {
    const existing = await this.repositories.deliveries.findByIdempotencyKey(
      scope,
      idempotencyKey,
    );
    if (existing !== null) {
      this.assertMatchingReplay(existing, requestHash);
    }
    return existing;
  }

  private assertMatchingReplay(existing: Delivery, requestHash: string): void {
    if (existing.requestHash !== requestHash) {
      throw new ApplicationError(
        "DELIVERY_IDEMPOTENCY_CONFLICT",
        "The idempotency key was already used for a different delivery request.",
        409,
      );
    }
  }
}
