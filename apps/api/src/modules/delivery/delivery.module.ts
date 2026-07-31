import {
  createDeliveryRepositories,
  createFoundationRepositories,
  createIdentityRepositories,
  PrismaDeliveryUnitOfWork,
  type PrismaClient,
} from "@outreach-iq/database";
import type { RequestHandler, Router } from "express";

import {
  environment as defaultEnvironment,
  type ServerEnvironment,
} from "../../config/environment.js";
import { ComplianceValidator } from "./compliance-validator.js";
import { CredentialVault } from "./credential-vault.js";
import {
  DeliveryController,
  DeliveryWebhookController,
} from "./delivery.controller.js";
import { DeliveryAuditService } from "./delivery-audit.service.js";
import { DeliveryMessageBuilder } from "./delivery-message-builder.js";
import { DeliveryOperationsService } from "./delivery-operations.service.js";
import { DeliveryPlanner } from "./delivery-planner.js";
import { createDeliveryRouter } from "./delivery.routes.js";
import { DeliveryScheduler } from "./delivery-scheduler.js";
import { DeliveryService } from "./delivery.service.js";
import { DeliverySettingsService } from "./delivery-settings.service.js";
import { DeliveryStateMachine } from "./delivery-state-machine.js";
import { createDeliveryWebhookRateLimit } from "./delivery-webhook-rate-limit.middleware.js";
import { GmailOAuthService } from "./providers/gmail/gmail-oauth.service.js";
import { GmailWebhookAdapter } from "./providers/gmail/gmail-webhook.adapter.js";
import { DeliveryQueues } from "./queues/delivery-queues.js";
import { RecipientHasher } from "./recipient-hasher.js";
import { SuppressionService } from "./suppression.service.js";
import { UnsubscribeService } from "./unsubscribe.service.js";
import { DeliveryWebhookService } from "./webhook.service.js";

export interface DeliveryModuleAuthentication {
  readonly authenticate: RequestHandler;
  readonly trustedRequest: RequestHandler;
}

export interface DeliveryModule {
  readonly close: () => Promise<void>;
  readonly router: Router;
}

export const createDeliveryModule = (
  client: PrismaClient,
  authentication: DeliveryModuleAuthentication,
  environment: ServerEnvironment = defaultEnvironment,
): DeliveryModule => {
  const repositories = createDeliveryRepositories(client);
  const foundation = createFoundationRepositories(client);
  const identity = createIdentityRepositories(client);
  const hasher = new RecipientHasher(
    environment.DELIVERY_SUPPRESSION_HASH_SECRET,
  );
  const suppressions = new SuppressionService(
    repositories.suppressions,
    hasher,
  );
  const audit = new DeliveryAuditService(foundation.auditLogs);
  const vault = new CredentialVault({
    activeKeyVersion: environment.DELIVERY_CREDENTIAL_ACTIVE_KEY_VERSION,
    encodedKeys: environment.DELIVERY_CREDENTIAL_ENCRYPTION_KEYS,
  });
  const gmailOAuth =
    environment.GMAIL_OAUTH_CLIENT_ID === undefined ||
    environment.GMAIL_OAUTH_CLIENT_SECRET === undefined
      ? null
      : new GmailOAuthService(
          repositories.oauthStates,
          repositories.senderIdentities,
          vault,
          {
            clientId: environment.GMAIL_OAUTH_CLIENT_ID,
            clientSecret: environment.GMAIL_OAUTH_CLIENT_SECRET,
            redirectUri: environment.GMAIL_OAUTH_REDIRECT_URI,
            stateTtlMs: environment.GMAIL_OAUTH_STATE_TTL_MS,
          },
        );
  const queues = environment.DELIVERY_ENABLED
    ? new DeliveryQueues({
        prefix: environment.DELIVERY_QUEUE_PREFIX,
        redisUrl: environment.REDIS_URL,
      })
    : null;
  const gmailWebhookAudience = environment.GMAIL_PUBSUB_AUDIENCE;
  const gmailWebhookServiceAccount =
    environment.GMAIL_PUBSUB_SERVICE_ACCOUNT_EMAIL;
  const gmailWebhookSubscription = environment.GMAIL_PUBSUB_SUBSCRIPTION;
  const gmailWebhook =
    queues !== null &&
    gmailWebhookAudience !== undefined &&
    gmailWebhookServiceAccount !== undefined &&
    gmailWebhookSubscription !== undefined
      ? new DeliveryWebhookService(
          repositories,
          new GmailWebhookAdapter({
            audience: gmailWebhookAudience,
            serviceAccountEmail: gmailWebhookServiceAccount,
            subscription: gmailWebhookSubscription,
          }),
          queues,
        )
      : null;
  const controller = new DeliveryController(
    new DeliveryService(
      repositories,
      new PrismaDeliveryUnitOfWork(client),
      new DeliveryScheduler(),
      new ComplianceValidator(),
      suppressions,
      new DeliveryPlanner(),
      new DeliveryMessageBuilder(),
      new DeliveryStateMachine(),
      hasher,
      audit,
      environment.DELIVERY_UNSUBSCRIBE_BASE_URL,
    ),
    new DeliverySettingsService(repositories, suppressions, hasher, audit),
    gmailOAuth,
    environment.DELIVERY_ENABLED,
    new DeliveryOperationsService(queues),
  );
  return {
    close: async () => {
      await queues?.close();
    },
    router: createDeliveryRouter({
      ...authentication,
      controller,
      webhookController: new DeliveryWebhookController(
        gmailWebhook,
        new UnsubscribeService(
          repositories,
          new PrismaDeliveryUnitOfWork(client),
          suppressions,
          new DeliveryStateMachine(),
        ),
      ),
      webhookRateLimit: createDeliveryWebhookRateLimit(
        identity.rateLimits,
        environment.DELIVERY_WEBHOOK_RATE_LIMIT_MAX,
        environment.DELIVERY_WEBHOOK_RATE_LIMIT_WINDOW_SECONDS * 1_000,
      ),
    }),
  };
};
