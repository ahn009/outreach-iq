import type {
  AiTenantScope,
  DeliveryRepositories,
  EmailProvider,
  SenderIdentity,
  SenderIdentityStatus,
  SuppressionReason,
} from "@outreach-iq/database";
import { IANAZone } from "luxon";

import { ApplicationError } from "../../shared/errors/application-error.js";
import type {
  AuthenticatedRequestContext,
  RequestMetadata,
} from "../authentication/authentication.types.js";
import type { DeliveryAuditService } from "./delivery-audit.service.js";
import type { RecipientHasher } from "./recipient-hasher.js";
import type { SuppressionService } from "./suppression.service.js";

const toScope = (context: AuthenticatedRequestContext): AiTenantScope => ({
  organizationId: context.organization.id,
  workspaceId: context.workspace.id,
});

const toPublicSuppression = (
  suppression: Awaited<
    ReturnType<DeliveryRepositories["suppressions"]["createWorkspace"]>
  >,
) => ({
  createdAt: suppression.createdAt,
  id: suppression.id,
  isActive: suppression.isActive,
  normalizedEmail: suppression.normalizedEmail,
  notes: suppression.notes,
  reason: suppression.reason,
  source: suppression.source,
  sourceReference: suppression.sourceReference,
  updatedAt: suppression.updatedAt,
  version: suppression.version,
});

export interface PublicSenderIdentity {
  readonly connected: boolean;
  readonly createdAt: Date;
  readonly dailyQuota: number;
  readonly displayName: string;
  readonly email: string;
  readonly hourlyQuota: number;
  readonly id: string;
  readonly provider: EmailProvider;
  readonly signature: string | null;
  readonly status: SenderIdentityStatus;
  readonly timezone: string;
  readonly updatedAt: Date;
  readonly version: number;
}

export const toPublicSenderIdentity = (
  sender: SenderIdentity,
): PublicSenderIdentity => ({
  connected:
    sender.oauthSubject !== null &&
    sender.encryptedRefreshToken !== null &&
    sender.status === "active",
  createdAt: sender.createdAt,
  dailyQuota: sender.dailyQuota,
  displayName: sender.displayName,
  email: sender.email,
  hourlyQuota: sender.hourlyQuota,
  id: sender.id,
  provider: sender.provider,
  signature: sender.signature,
  status: sender.status,
  timezone: sender.timezone,
  updatedAt: sender.updatedAt,
  version: sender.version,
});

export class DeliverySettingsService {
  public constructor(
    private readonly repositories: DeliveryRepositories,
    private readonly suppression: SuppressionService,
    private readonly hasher: RecipientHasher,
    private readonly audit: DeliveryAuditService,
  ) {}

  public async createSender(
    input: {
      readonly dailyQuota: number;
      readonly displayName: string;
      readonly email: string;
      readonly hourlyQuota: number;
      readonly provider: EmailProvider;
      readonly signature: string | null;
      readonly timezone: string;
    },
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<PublicSenderIdentity> {
    this.assertTimezone(input.timezone);
    const normalizedEmail = this.hasher.normalize(input.email);
    const sender = await this.repositories.senderIdentities.create({
      ...toScope(context),
      ...input,
      createdByUserId: context.user.id,
      email: normalizedEmail,
      normalizedEmail,
    });
    await this.audit.record(
      {
        action: "sender_identity.created",
        entityId: sender.id,
        entityType: "sender_identity",
        metadata: { provider: sender.provider },
      },
      context,
      request,
    );
    return toPublicSenderIdentity(sender);
  }

  public async listSenders(
    context: AuthenticatedRequestContext,
  ): Promise<readonly PublicSenderIdentity[]> {
    return (
      await this.repositories.senderIdentities.list(toScope(context))
    ).map(toPublicSenderIdentity);
  }

  public async updateSender(
    id: string,
    expectedVersion: number,
    input: {
      readonly dailyQuota?: number;
      readonly displayName?: string;
      readonly hourlyQuota?: number;
      readonly signature?: string | null;
      readonly status?: SenderIdentityStatus;
      readonly timezone?: string;
    },
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<PublicSenderIdentity> {
    if (input.timezone !== undefined) {
      this.assertTimezone(input.timezone);
    }
    const sender = await this.repositories.senderIdentities.update(
      toScope(context),
      id,
      expectedVersion,
      input,
    );
    await this.audit.record(
      {
        action: "sender_identity.updated",
        entityId: id,
        entityType: "sender_identity",
      },
      context,
      request,
    );
    return toPublicSenderIdentity(sender);
  }

  public async deleteSender(
    id: string,
    expectedVersion: number,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<void> {
    await this.repositories.senderIdentities.softDelete(
      toScope(context),
      id,
      expectedVersion,
      new Date(),
    );
    await this.audit.record(
      {
        action: "sender_identity.deleted",
        entityId: id,
        entityType: "sender_identity",
      },
      context,
      request,
    );
  }

  public getCompliance(context: AuthenticatedRequestContext) {
    return this.repositories.compliance.find(toScope(context));
  }

  public async upsertCompliance(
    input: {
      readonly companyName: string;
      readonly expectedVersion: number | null;
      readonly isEnabled: boolean;
      readonly postalAddress: string;
      readonly unsubscribeText: string;
    },
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ) {
    const profile = await this.repositories.compliance.upsert(
      {
        ...toScope(context),
        companyName: input.companyName,
        isEnabled: input.isEnabled,
        postalAddress: input.postalAddress,
        unsubscribeText: input.unsubscribeText,
      },
      input.expectedVersion,
    );
    await this.audit.record(
      {
        action: "delivery_compliance.updated",
        entityId: profile.id,
        entityType: "delivery_compliance_profile",
      },
      context,
      request,
    );
    return profile;
  }

  public async listSuppressions(context: AuthenticatedRequestContext) {
    return (
      await this.repositories.suppressions.listWorkspace(toScope(context))
    ).map(toPublicSuppression);
  }

  public listWebhookEvents(
    limit: number,
    context: AuthenticatedRequestContext,
  ) {
    return this.repositories.webhooks.list(toScope(context), limit);
  }

  public async addSuppression(
    input: {
      readonly email: string;
      readonly notes: string | null;
      readonly reason: SuppressionReason;
    },
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ) {
    const suppression = await this.suppression.add(toScope(context), {
      email: input.email,
      notes: input.notes,
      reason: input.reason,
      source: "manual",
      sourceReference: null,
    });
    await this.audit.record(
      {
        action: "suppression.created",
        entityId: suppression.id,
        entityType: "workspace_suppression",
        metadata: { reason: suppression.reason },
      },
      context,
      request,
    );
    return toPublicSuppression(suppression);
  }

  public async removeSuppression(
    id: string,
    expectedVersion: number,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<void> {
    await this.repositories.suppressions.deactivateWorkspace(
      toScope(context),
      id,
      expectedVersion,
      new Date(),
    );
    await this.audit.record(
      {
        action: "suppression.removed",
        entityId: id,
        entityType: "workspace_suppression",
      },
      context,
      request,
    );
  }

  private assertTimezone(timezone: string): void {
    if (!IANAZone.isValidZone(timezone)) {
      throw new ApplicationError(
        "SENDER_TIMEZONE_INVALID",
        "A valid IANA timezone is required.",
        422,
      );
    }
  }
}
