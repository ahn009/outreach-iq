import type {
  AiTenantScope,
  Delivery,
  DeliveryRepositories,
  DeliveryUnitOfWork,
  SenderIdentity,
} from "@outreach-iq/database";
import { z } from "zod";

import { ApplicationError } from "../../../shared/errors/application-error.js";
import type { ComplianceValidator } from "../compliance-validator.js";
import type { DeliveryStateMachine } from "../delivery-state-machine.js";
import type { GmailOAuthService } from "../providers/gmail/gmail-oauth.service.js";
import type { ProviderRegistry } from "../providers/email-provider.js";
import { ProviderError } from "../providers/provider-errors.js";
import type { RedisDeliveryRateLimiter } from "../queues/redis-rate-limiter.js";
import type { SuppressionService } from "../suppression.service.js";

export interface DeliveryExecutorOptions {
  readonly ambiguousRecoveryMs: number;
  readonly domainLimit: number;
  readonly domainWindowMs: number;
  readonly providerLimit: number;
  readonly providerWindowMs: number;
}

export interface DeliveryExecutionCommand extends AiTenantScope {
  readonly deliveryId: string;
}

export interface DeliveryExecutionResult {
  readonly outcome:
    "sent" | "failed" | "deferred" | "rate_limited" | "in_flight" | "skipped";
  readonly retryAfterMs: number | null;
  readonly retryable: boolean;
}

const recipientDomain = (email: string): string => {
  const normalized = z.email().parse(email).toLowerCase();
  return normalized.slice(normalized.lastIndexOf("@") + 1);
};

const failureReason = (error: ProviderError): string =>
  error.message.slice(0, 500);

const permanentPreSendFailures = new Set([
  "DELIVERY_COMPLIANCE_PROFILE_REQUIRED",
  "DELIVERY_DRAFT_NOT_APPROVED",
  "DELIVERY_PROVIDER_NOT_CONFIGURED",
  "DELIVERY_RECIPIENT_INVALID",
  "DELIVERY_RECIPIENT_MISMATCH",
  "DELIVERY_RECIPIENT_SUPPRESSED",
  "DELIVERY_SENDER_INACTIVE",
  "DELIVERY_SOURCE_MISSING",
]);

export class DeliveryExecutor {
  public constructor(
    private readonly repositories: DeliveryRepositories,
    private readonly unitOfWork: DeliveryUnitOfWork,
    private readonly compliance: ComplianceValidator,
    private readonly suppressions: SuppressionService,
    private readonly rateLimiter: RedisDeliveryRateLimiter,
    private readonly gmailOAuth: GmailOAuthService,
    private readonly providers: ProviderRegistry,
    private readonly stateMachine: DeliveryStateMachine,
    private readonly options: DeliveryExecutorOptions,
    private readonly now: () => Date = () => new Date(),
  ) {}

  public async execute(
    command: DeliveryExecutionCommand,
  ): Promise<DeliveryExecutionResult> {
    const scope = {
      organizationId: command.organizationId,
      workspaceId: command.workspaceId,
    };
    let aggregate = await this.repositories.deliveries.findById(
      scope,
      command.deliveryId,
    );
    if (aggregate === null) {
      throw new ApplicationError(
        "DELIVERY_NOT_FOUND",
        "The queued delivery was not found.",
        404,
      );
    }
    if (
      [
        "sent",
        "delivered",
        "opened",
        "clicked",
        "bounced",
        "complained",
        "unsubscribed",
        "failed",
        "cancelled",
      ].includes(aggregate.status)
    ) {
      return { outcome: "skipped", retryAfterMs: null, retryable: false };
    }
    if (aggregate.status === "sending") {
      return this.recoverOrWait(scope, aggregate);
    }
    if (aggregate.status === "pending" || aggregate.status === "deferred") {
      aggregate = await this.transitionToQueued(scope, aggregate);
    }

    let validation: Awaited<ReturnType<DeliveryExecutor["loadAndValidate"]>>;
    try {
      validation = await this.loadAndValidate(scope, aggregate);
    } catch (error: unknown) {
      if (
        error instanceof ApplicationError &&
        this.isPermanentPreSendFailure(error.code)
      ) {
        await this.failBeforeSend(scope, aggregate, error);
        return { outcome: "failed", retryAfterMs: null, retryable: false };
      }
      throw error;
    }
    let provider: ReturnType<ProviderRegistry["get"]>;
    try {
      provider = this.providers.get(validation.sender.provider);
    } catch {
      const error = new ApplicationError(
        "DELIVERY_PROVIDER_NOT_CONFIGURED",
        "The sender provider is not configured.",
        422,
      );
      await this.failBeforeSend(scope, aggregate, error);
      return { outcome: "failed", retryAfterMs: null, retryable: false };
    }
    const accessToken =
      validation.sender.provider === "gmail"
        ? await this.gmailOAuth.getAccessToken(validation.sender)
        : (() => {
            throw new ApplicationError(
              "DELIVERY_PROVIDER_NOT_CONFIGURED",
              "The sender provider is not configured.",
              422,
            );
          })();
    const limit = await this.rateLimiter.acquire({
      domain: recipientDomain(validation.message.recipientEmail),
      domainLimit: this.options.domainLimit,
      domainWindowMs: this.options.domainWindowMs,
      provider: validation.sender.provider,
      providerLimit: this.options.providerLimit,
      providerWindowMs: this.options.providerWindowMs,
      senderDailyLimit: validation.sender.dailyQuota,
      senderHourlyLimit: validation.sender.hourlyQuota,
      senderIdentityId: validation.sender.id,
    });
    if (!limit.allowed) {
      return {
        outcome: "rate_limited",
        retryAfterMs: limit.retryAfterMs,
        retryable: true,
      };
    }
    const sending = await this.beginAttempt(scope, aggregate);
    try {
      const providerMessage = {
        bodyHtml: validation.message.bodyHtml,
        bodyText: validation.message.bodyText,
        deliveryId: sending.id,
        recipientEmail: validation.message.recipientEmail,
        recipientName: validation.message.recipientName,
        senderDisplayName: validation.sender.displayName,
        senderEmail: validation.sender.normalizedEmail,
        stableMessageId: validation.message.stableMessageId,
        subject: validation.message.subject,
        unsubscribeUrl: validation.message.unsubscribeUrl,
      };
      const result = await this.sendWithCredentialRefresh(
        validation.sender,
        provider,
        providerMessage,
        accessToken,
      );
      await this.finishSuccess(scope, sending, result);
      return { outcome: "sent", retryAfterMs: null, retryable: false };
    } catch (error: unknown) {
      const providerError =
        error instanceof ProviderError
          ? error
          : new ProviderError("The provider failed unexpectedly.", {
              ambiguous: true,
              code: "PROVIDER_UNKNOWN_AMBIGUOUS",
              kind: "unknown",
              retryable: false,
            });
      await this.finishFailure(
        scope,
        sending,
        validation.sender,
        providerError,
      );
      return {
        outcome:
          providerError.retryable || providerError.ambiguous
            ? "deferred"
            : "failed",
        retryAfterMs: providerError.retryAfterMs,
        retryable: providerError.retryable,
      };
    }
  }

  private async sendWithCredentialRefresh(
    sender: SenderIdentity,
    provider: ReturnType<ProviderRegistry["get"]>,
    message: Parameters<ReturnType<ProviderRegistry["get"]>["send"]>[0],
    accessToken: string,
  ) {
    try {
      return await provider.send(message, { accessToken });
    } catch (error: unknown) {
      if (
        !(error instanceof ProviderError) ||
        error.kind !== "authentication" ||
        sender.provider !== "gmail"
      ) {
        throw error;
      }
      this.gmailOAuth.invalidateAccessToken(sender.id);
      let refreshedToken: string;
      try {
        refreshedToken = await this.gmailOAuth.getAccessToken(sender);
      } catch {
        throw new ProviderError("Gmail authorization could not be refreshed.", {
          ambiguous: false,
          code: "GMAIL_REFRESH_FAILED",
          kind: "authentication",
          retryable: false,
        });
      }
      return provider.send(message, { accessToken: refreshedToken });
    }
  }

  private async loadAndValidate(scope: AiTenantScope, aggregate: Delivery) {
    return this.unitOfWork.execute(
      scope,
      async ({ delivery, emailDrafts, leads }) => {
        const current = await delivery.deliveries.findById(scope, aggregate.id);
        if (current === null || current.status !== "queued") {
          throw new ApplicationError(
            "DELIVERY_NOT_QUEUED",
            "The delivery is no longer queued.",
            409,
          );
        }
        const [draft, message, sender, profile] = await Promise.all([
          emailDrafts.drafts.findById(scope, current.draftId),
          delivery.messages.findByDeliveryId(scope, current.id),
          delivery.senderIdentities.findById(scope, current.senderIdentityId),
          delivery.compliance.find(scope),
        ]);
        if (draft === null || message === null) {
          throw new ApplicationError(
            "DELIVERY_SOURCE_MISSING",
            "The approved draft or immutable delivery message is missing.",
            409,
          );
        }
        const [version, contact] = await Promise.all([
          emailDrafts.versions.findByNumber(
            scope,
            draft.id,
            draft.currentVersionNumber,
          ),
          leads.contacts.findById(scope, current.contactId),
        ]);
        if (version === null || contact === null) {
          throw new ApplicationError(
            "DELIVERY_SOURCE_MISSING",
            "The approved draft version or recipient is missing.",
            409,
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
        return { message, sender: allowed.sender };
      },
    );
  }

  private isPermanentPreSendFailure(code: string): boolean {
    return permanentPreSendFailures.has(code);
  }

  private failBeforeSend(
    scope: AiTenantScope,
    aggregate: Delivery,
    error: ApplicationError,
  ): Promise<void> {
    return this.unitOfWork.execute(
      scope,
      async ({ delivery }) => {
        const current = await delivery.deliveries.findById(scope, aggregate.id);
        if (current === null || current.status !== "queued") {
          return;
        }
        await delivery.deliveries.updateProjection(
          scope,
          current.id,
          current.version,
          {
            lastFailureCode: error.code,
            lastFailureReason: error.message.slice(0, 500),
            status: "failed",
          },
        );
        await delivery.events.append({
          ...scope,
          actorUserId: null,
          deliveryId: current.id,
          fromStatus: "queued",
          metadata: { preSend: true },
          occurredAt: this.now(),
          reason: error.message.slice(0, 500),
          reasonCode: error.code,
          toStatus: "failed",
        });
      },
      { isolationLevel: "Serializable" },
    );
  }

  private transitionToQueued(
    scope: AiTenantScope,
    aggregate: Delivery,
  ): Promise<Delivery> {
    return this.unitOfWork.execute(
      scope,
      async ({ delivery }) => {
        const current = await delivery.deliveries.findById(scope, aggregate.id);
        if (current === null) {
          throw new ApplicationError(
            "DELIVERY_NOT_FOUND",
            "The delivery was not found.",
            404,
          );
        }
        if (current.status === "queued") {
          return current;
        }
        this.stateMachine.assertTransition(current.status, "queued");
        const queued = await delivery.deliveries.updateProjection(
          scope,
          current.id,
          current.version,
          { status: "queued" },
        );
        await delivery.events.append({
          ...scope,
          actorUserId: null,
          deliveryId: current.id,
          fromStatus: current.status,
          metadata: {},
          occurredAt: this.now(),
          reason: null,
          reasonCode: "worker_queued",
          toStatus: "queued",
        });
        return queued;
      },
      { isolationLevel: "Serializable" },
    );
  }

  private beginAttempt(
    scope: AiTenantScope,
    aggregate: Delivery,
  ): Promise<Delivery> {
    return this.unitOfWork.execute(
      scope,
      async ({ delivery }) => {
        const current = await delivery.deliveries.findById(scope, aggregate.id);
        if (current === null || current.status !== "queued") {
          throw new ApplicationError(
            "DELIVERY_NOT_QUEUED",
            "The delivery is no longer queued.",
            409,
          );
        }
        const attemptNumber = current.attemptCount + 1;
        const sending = await delivery.deliveries.updateProjection(
          scope,
          current.id,
          current.version,
          { attemptCount: attemptNumber, status: "sending" },
        );
        await delivery.attempts.append({
          ...scope,
          attemptNumber,
          deliveryId: current.id,
          failureCode: null,
          failureReason: null,
          finishedAt: null,
          latencyMs: null,
          provider: current.provider,
          providerMessageId: null,
          providerResponse: null,
          providerThreadId: null,
          retryable: false,
          sequence: 1,
          startedAt: this.now(),
          status: "started",
        });
        await delivery.events.append({
          ...scope,
          actorUserId: null,
          deliveryId: current.id,
          fromStatus: "queued",
          metadata: { attemptNumber },
          occurredAt: this.now(),
          reason: null,
          reasonCode: "provider_send_started",
          toStatus: "sending",
        });
        return sending;
      },
      { isolationLevel: "Serializable" },
    );
  }

  private finishSuccess(
    scope: AiTenantScope,
    aggregate: Delivery,
    result: {
      readonly latencyMs: number;
      readonly providerMessageId: string;
      readonly providerResponse: Readonly<Record<string, string>>;
      readonly providerThreadId: string | null;
    },
  ): Promise<void> {
    return this.unitOfWork.execute(
      scope,
      async ({ delivery }) => {
        const current = await delivery.deliveries.findById(scope, aggregate.id);
        if (current === null || current.status !== "sending") {
          throw new ApplicationError(
            "DELIVERY_SEND_STATE_CONFLICT",
            "The delivery state changed during provider sending.",
            409,
          );
        }
        await delivery.attempts.append({
          ...scope,
          attemptNumber: current.attemptCount,
          deliveryId: current.id,
          failureCode: null,
          failureReason: null,
          finishedAt: this.now(),
          latencyMs: result.latencyMs,
          provider: current.provider,
          providerMessageId: result.providerMessageId,
          providerResponse: result.providerResponse,
          providerThreadId: result.providerThreadId,
          retryable: false,
          sequence: 2,
          startedAt: aggregate.updatedAt,
          status: "succeeded",
        });
        await delivery.deliveries.updateProjection(
          scope,
          current.id,
          current.version,
          {
            lastFailureCode: null,
            lastFailureReason: null,
            providerMessageId: result.providerMessageId,
            providerThreadId: result.providerThreadId,
            status: "sent",
          },
        );
        await delivery.events.append({
          ...scope,
          actorUserId: null,
          deliveryId: current.id,
          fromStatus: "sending",
          metadata: {
            attemptNumber: current.attemptCount,
            providerMessageId: result.providerMessageId,
          },
          occurredAt: this.now(),
          reason: null,
          reasonCode: "provider_accepted",
          toStatus: "sent",
        });
      },
      { isolationLevel: "Serializable" },
    );
  }

  private finishFailure(
    scope: AiTenantScope,
    aggregate: Delivery,
    sender: SenderIdentity,
    error: ProviderError,
  ): Promise<void> {
    return this.unitOfWork.execute(
      scope,
      async ({ delivery }) => {
        const current = await delivery.deliveries.findById(scope, aggregate.id);
        if (current === null || current.status !== "sending") {
          throw new ApplicationError(
            "DELIVERY_SEND_STATE_CONFLICT",
            "The delivery state changed during provider sending.",
            409,
          );
        }
        const target =
          error.retryable || error.ambiguous ? "deferred" : "failed";
        await delivery.attempts.append({
          ...scope,
          attemptNumber: current.attemptCount,
          deliveryId: current.id,
          failureCode: error.code,
          failureReason: failureReason(error),
          finishedAt: this.now(),
          latencyMs: null,
          provider: current.provider,
          providerMessageId: null,
          providerResponse: null,
          providerThreadId: null,
          retryable: error.retryable,
          sequence: 2,
          startedAt: aggregate.updatedAt,
          status: error.ambiguous
            ? "ambiguous"
            : error.retryable
              ? "retryable_failure"
              : "permanent_failure",
        });
        await delivery.deliveries.updateProjection(
          scope,
          current.id,
          current.version,
          {
            lastFailureCode: error.code,
            lastFailureReason: failureReason(error),
            status: target,
          },
        );
        await delivery.events.append({
          ...scope,
          actorUserId: null,
          deliveryId: current.id,
          fromStatus: "sending",
          metadata: {
            ambiguous: error.ambiguous,
            attemptNumber: current.attemptCount,
            retryable: error.retryable,
          },
          occurredAt: this.now(),
          reason: failureReason(error),
          reasonCode: error.code,
          toStatus: target,
        });
        if (error.kind === "authentication") {
          await delivery.senderIdentities.update(
            scope,
            sender.id,
            sender.version,
            { status: "needs_reauthorization" },
          );
        }
      },
      { isolationLevel: "Serializable" },
    );
  }

  private async recoverOrWait(
    scope: AiTenantScope,
    aggregate: Delivery,
  ): Promise<DeliveryExecutionResult> {
    const attempts = await this.repositories.attempts.list(scope, aggregate.id);
    const started = [...attempts]
      .reverse()
      .find(
        (attempt) =>
          attempt.attemptNumber === aggregate.attemptCount &&
          attempt.status === "started",
      );
    const age =
      started === undefined
        ? Number.POSITIVE_INFINITY
        : this.now().getTime() - started.startedAt.getTime();
    if (age < this.options.ambiguousRecoveryMs) {
      return {
        outcome: "in_flight",
        retryAfterMs: this.options.ambiguousRecoveryMs - age,
        retryable: true,
      };
    }
    const error = new ProviderError(
      "The previous provider send ended without a recorded result.",
      {
        ambiguous: true,
        code: "PROVIDER_SEND_RECOVERY_AMBIGUOUS",
        kind: "unknown",
        retryable: false,
      },
    );
    await this.finishFailure(
      scope,
      aggregate,
      await this.requireSender(scope, aggregate),
      error,
    );
    return { outcome: "deferred", retryAfterMs: null, retryable: false };
  }

  private async requireSender(
    scope: AiTenantScope,
    aggregate: Delivery,
  ): Promise<SenderIdentity> {
    const sender = await this.repositories.senderIdentities.findById(
      scope,
      aggregate.senderIdentityId,
    );
    if (sender === null) {
      throw new ApplicationError(
        "DELIVERY_SENDER_NOT_FOUND",
        "The delivery sender was not found.",
        404,
      );
    }
    return sender;
  }
}
