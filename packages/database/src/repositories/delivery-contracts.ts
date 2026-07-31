import type {
  AiTenantScope,
  AiJsonObject,
  Delivery,
  DeliveryAttempt,
  DeliveryAttemptStatus,
  DeliveryComplianceProfile,
  DeliveryEvent,
  DeliveryListQuery,
  DeliveryMessage,
  DeliveryOAuthState,
  DeliveryOutboxEvent,
  DeliveryOutboxStatus,
  DeliveryScheduleMode,
  DeliveryStatus,
  DeliveryWebhookEvent,
  DeliveryWebhookStatus,
  EmailProvider,
  EncryptedSecret,
  GlobalSuppression,
  Page,
  SenderIdentity,
  SenderIdentityStatus,
  SuppressionReason,
  WorkspaceSuppression,
} from "../domain/index.js";

export interface CreateSenderIdentityInput extends AiTenantScope {
  readonly createdByUserId: string | null;
  readonly dailyQuota: number;
  readonly displayName: string;
  readonly email: string;
  readonly hourlyQuota: number;
  readonly normalizedEmail: string;
  readonly provider: EmailProvider;
  readonly signature: string | null;
  readonly timezone: string;
}

export interface UpdateSenderIdentityInput {
  readonly dailyQuota?: number;
  readonly displayName?: string;
  readonly hourlyQuota?: number;
  readonly signature?: string | null;
  readonly status?: SenderIdentityStatus;
  readonly timezone?: string;
}

export interface SenderIdentityCredentialInput {
  readonly oauthScopes: readonly string[];
  readonly oauthSubject: string;
  readonly refreshToken: EncryptedSecret;
  readonly status: SenderIdentityStatus;
}

export interface SenderIdentityRepository {
  create(input: CreateSenderIdentityInput): Promise<SenderIdentity>;
  findById(scope: AiTenantScope, id: string): Promise<SenderIdentity | null>;
  findActiveByProviderEmail(
    provider: EmailProvider,
    normalizedEmail: string,
  ): Promise<SenderIdentity | null>;
  list(scope: AiTenantScope): Promise<readonly SenderIdentity[]>;
  setCredentials(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    input: SenderIdentityCredentialInput,
  ): Promise<SenderIdentity>;
  softDelete(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    deletedAt: Date,
  ): Promise<SenderIdentity>;
  update(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    input: UpdateSenderIdentityInput,
  ): Promise<SenderIdentity>;
}

export interface UpsertDeliveryComplianceProfileInput extends AiTenantScope {
  readonly companyName: string;
  readonly isEnabled: boolean;
  readonly postalAddress: string;
  readonly unsubscribeText: string;
}

export interface DeliveryComplianceRepository {
  find(scope: AiTenantScope): Promise<DeliveryComplianceProfile | null>;
  upsert(
    input: UpsertDeliveryComplianceProfileInput,
    expectedVersion: number | null,
  ): Promise<DeliveryComplianceProfile>;
}

export interface CreateWorkspaceSuppressionInput extends AiTenantScope {
  readonly emailHash: string;
  readonly normalizedEmail: string;
  readonly notes: string | null;
  readonly reason: SuppressionReason;
  readonly source: string;
  readonly sourceReference: string | null;
}

export interface SuppressionRepository {
  createWorkspace(
    input: CreateWorkspaceSuppressionInput,
  ): Promise<WorkspaceSuppression>;
  deactivateWorkspace(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    deletedAt: Date,
  ): Promise<WorkspaceSuppression>;
  findActiveGlobal(emailHash: string): Promise<GlobalSuppression | null>;
  findActiveWorkspace(
    scope: AiTenantScope,
    emailHash: string,
  ): Promise<WorkspaceSuppression | null>;
  listWorkspace(scope: AiTenantScope): Promise<readonly WorkspaceSuppression[]>;
}

export interface CreateDeliveryInput extends AiTenantScope {
  readonly contactId: string;
  readonly correlationId: string;
  readonly createdByUserId: string | null;
  readonly draftId: string;
  readonly draftVersionId: string;
  readonly id: string;
  readonly idempotencyKey: string;
  readonly provider: EmailProvider;
  readonly requestHash: string;
  readonly scheduledFor: Date;
  readonly scheduleMode: DeliveryScheduleMode;
  readonly schedulePolicy: AiJsonObject;
  readonly scheduleTimezone: string;
  readonly senderIdentityId: string;
}

export interface UpdateDeliveryProjectionInput {
  readonly attemptCount?: number;
  readonly cancelledAt?: Date | null;
  readonly lastFailureCode?: string | null;
  readonly lastFailureReason?: string | null;
  readonly providerMessageId?: string | null;
  readonly providerThreadId?: string | null;
  readonly status?: DeliveryStatus;
}

export interface DeliveryRepository {
  create(input: CreateDeliveryInput): Promise<Delivery>;
  findById(scope: AiTenantScope, id: string): Promise<Delivery | null>;
  findByIdempotencyKey(
    scope: AiTenantScope,
    idempotencyKey: string,
  ): Promise<Delivery | null>;
  findByProviderMessage(
    provider: EmailProvider,
    providerMessageId: string,
  ): Promise<Delivery | null>;
  list(scope: AiTenantScope, query: DeliveryListQuery): Promise<Page<Delivery>>;
  updateProjection(
    scope: AiTenantScope,
    id: string,
    expectedVersion: number,
    input: UpdateDeliveryProjectionInput,
  ): Promise<Delivery>;
}

export interface CreateDeliveryMessageInput extends AiTenantScope {
  readonly bodyHtml: string;
  readonly bodyText: string;
  readonly contentHash: string;
  readonly deliveryId: string;
  readonly recipientEmail: string;
  readonly recipientName: string | null;
  readonly stableMessageId: string;
  readonly subject: string;
  readonly unsubscribeTokenHash: string;
  readonly unsubscribeUrl: string;
}

export interface DeliveryMessageRepository {
  create(input: CreateDeliveryMessageInput): Promise<DeliveryMessage>;
  findByDeliveryId(
    scope: AiTenantScope,
    deliveryId: string,
  ): Promise<DeliveryMessage | null>;
  findByUnsubscribeTokenHash(
    unsubscribeTokenHash: string,
  ): Promise<DeliveryMessage | null>;
}

export interface AppendDeliveryEventInput extends AiTenantScope {
  readonly actorUserId: string | null;
  readonly deliveryId: string;
  readonly fromStatus: DeliveryStatus | null;
  readonly metadata: AiJsonObject;
  readonly occurredAt: Date;
  readonly reason: string | null;
  readonly reasonCode: string | null;
  readonly toStatus: DeliveryStatus;
}

export interface DeliveryEventRepository {
  append(input: AppendDeliveryEventInput): Promise<DeliveryEvent>;
  list(
    scope: AiTenantScope,
    deliveryId: string,
  ): Promise<readonly DeliveryEvent[]>;
}

export interface AppendDeliveryAttemptInput extends AiTenantScope {
  readonly attemptNumber: number;
  readonly deliveryId: string;
  readonly failureCode: string | null;
  readonly failureReason: string | null;
  readonly finishedAt: Date | null;
  readonly latencyMs: number | null;
  readonly provider: EmailProvider;
  readonly providerMessageId: string | null;
  readonly providerResponse: AiJsonObject | null;
  readonly providerThreadId: string | null;
  readonly retryable: boolean;
  readonly sequence: number;
  readonly startedAt: Date;
  readonly status: DeliveryAttemptStatus;
}

export interface DeliveryAttemptRepository {
  append(input: AppendDeliveryAttemptInput): Promise<DeliveryAttempt>;
  list(
    scope: AiTenantScope,
    deliveryId: string,
  ): Promise<readonly DeliveryAttempt[]>;
}

export interface CreateDeliveryOutboxInput extends AiTenantScope {
  readonly availableAt: Date;
  readonly deliveryId: string;
  readonly eventType: string;
  readonly payload: AiJsonObject;
}

export interface DeliveryOutboxRepository {
  create(input: CreateDeliveryOutboxInput): Promise<DeliveryOutboxEvent>;
  findById(id: string): Promise<DeliveryOutboxEvent | null>;
  listReady(now: Date, limit: number): Promise<readonly DeliveryOutboxEvent[]>;
  updateStatus(
    id: string,
    expectedStatus: DeliveryOutboxStatus,
    status: DeliveryOutboxStatus,
    input: {
      readonly attemptCount: number;
      readonly availableAt: Date;
      readonly lastFailureReason: string | null;
      readonly publishedAt: Date | null;
    },
  ): Promise<DeliveryOutboxEvent | null>;
}

export interface CreateDeliveryWebhookEventInput extends AiTenantScope {
  readonly deliveryId: string | null;
  readonly eventType: string;
  readonly occurredAt: Date;
  readonly payload: AiJsonObject;
  readonly provider: EmailProvider;
  readonly providerEventId: string;
  readonly providerMessageId: string | null;
}

export interface DeliveryWebhookRepository {
  create(input: CreateDeliveryWebhookEventInput): Promise<DeliveryWebhookEvent>;
  findByProviderEvent(
    provider: EmailProvider,
    providerEventId: string,
  ): Promise<DeliveryWebhookEvent | null>;
  findById(
    scope: AiTenantScope,
    id: string,
  ): Promise<DeliveryWebhookEvent | null>;
  list(
    scope: AiTenantScope,
    limit: number,
  ): Promise<readonly DeliveryWebhookEvent[]>;
  updateStatus(
    scope: AiTenantScope,
    id: string,
    expectedStatus: DeliveryWebhookStatus,
    status: DeliveryWebhookStatus,
    input: {
      readonly failureReason: string | null;
      readonly processedAt: Date | null;
    },
  ): Promise<DeliveryWebhookEvent>;
}

export interface CreateDeliveryOAuthStateInput extends AiTenantScope {
  readonly codeVerifier: EncryptedSecret;
  readonly expiresAt: Date;
  readonly redirectUri: string;
  readonly returnPath: string;
  readonly senderIdentityId: string;
  readonly stateHash: string;
  readonly userId: string;
}

export interface DeliveryOAuthStateRepository {
  consume(stateHash: string, now: Date): Promise<DeliveryOAuthState | null>;
  create(input: CreateDeliveryOAuthStateInput): Promise<DeliveryOAuthState>;
}

export interface DeliveryRepositories {
  readonly attempts: DeliveryAttemptRepository;
  readonly compliance: DeliveryComplianceRepository;
  readonly deliveries: DeliveryRepository;
  readonly events: DeliveryEventRepository;
  readonly messages: DeliveryMessageRepository;
  readonly oauthStates: DeliveryOAuthStateRepository;
  readonly outbox: DeliveryOutboxRepository;
  readonly senderIdentities: SenderIdentityRepository;
  readonly suppressions: SuppressionRepository;
  readonly webhooks: DeliveryWebhookRepository;
}
