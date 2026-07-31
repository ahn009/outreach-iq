import {
  createDeliveryRepositories,
  PrismaDeliveryUnitOfWork,
  type PrismaClient,
} from "@outreach-iq/database";
import type { Logger } from "pino";

import type { ServerEnvironment } from "../../../config/environment.js";
import { ComplianceValidator } from "../compliance-validator.js";
import { CredentialVault } from "../credential-vault.js";
import { DeliveryStateMachine } from "../delivery-state-machine.js";
import { OutboxRelay } from "../outbox-relay.js";
import { StaticProviderRegistry } from "../providers/email-provider.js";
import { GmailOAuthService } from "../providers/gmail/gmail-oauth.service.js";
import { GmailProvider } from "../providers/gmail/gmail.provider.js";
import { DeliveryQueues } from "../queues/delivery-queues.js";
import { RedisDeliveryRateLimiter } from "../queues/redis-rate-limiter.js";
import { RecipientHasher } from "../recipient-hasher.js";
import { SuppressionService } from "../suppression.service.js";
import { DeliveryExecutor } from "./delivery-executor.js";
import { DeliveryWorkerRuntime } from "./delivery.worker.js";
import { DeliveryWebhookWorker } from "./webhook.worker.js";
import { OutboxPoller } from "./outbox-poller.js";

export interface OutboundDeliveryWorker {
  readonly close: () => Promise<void>;
  readonly start: () => Promise<void>;
}

const requireGmailConfiguration = (
  environment: ServerEnvironment,
): { readonly clientId: string; readonly clientSecret: string } => {
  if (
    environment.GMAIL_OAUTH_CLIENT_ID === undefined ||
    environment.GMAIL_OAUTH_CLIENT_SECRET === undefined
  ) {
    throw new Error(
      "Gmail OAuth credentials are required by the delivery worker.",
    );
  }
  return {
    clientId: environment.GMAIL_OAUTH_CLIENT_ID,
    clientSecret: environment.GMAIL_OAUTH_CLIENT_SECRET,
  };
};

export const createOutboundDeliveryWorker = (
  client: PrismaClient,
  environment: ServerEnvironment,
  logger: Logger,
): OutboundDeliveryWorker => {
  if (!environment.DELIVERY_ENABLED) {
    throw new Error(
      "The outbound delivery worker cannot start while DELIVERY_ENABLED is false.",
    );
  }
  const gmailConfiguration = requireGmailConfiguration(environment);
  const repositories = createDeliveryRepositories(client);
  const unitOfWork = new PrismaDeliveryUnitOfWork(client);
  const queues = new DeliveryQueues({
    prefix: environment.DELIVERY_QUEUE_PREFIX,
    redisUrl: environment.REDIS_URL,
  });
  const hasher = new RecipientHasher(
    environment.DELIVERY_SUPPRESSION_HASH_SECRET,
  );
  const suppressions = new SuppressionService(
    repositories.suppressions,
    hasher,
  );
  const vault = new CredentialVault({
    activeKeyVersion: environment.DELIVERY_CREDENTIAL_ACTIVE_KEY_VERSION,
    encodedKeys: environment.DELIVERY_CREDENTIAL_ENCRYPTION_KEYS,
  });
  const gmailOAuth = new GmailOAuthService(
    repositories.oauthStates,
    repositories.senderIdentities,
    vault,
    {
      clientId: gmailConfiguration.clientId,
      clientSecret: gmailConfiguration.clientSecret,
      redirectUri: environment.GMAIL_OAUTH_REDIRECT_URI,
      stateTtlMs: environment.GMAIL_OAUTH_STATE_TTL_MS,
    },
  );
  const stateMachine = new DeliveryStateMachine();
  const executor = new DeliveryExecutor(
    repositories,
    unitOfWork,
    new ComplianceValidator(),
    suppressions,
    new RedisDeliveryRateLimiter(
      queues.connection,
      `${environment.DELIVERY_QUEUE_PREFIX}:rate-limit`,
    ),
    gmailOAuth,
    new StaticProviderRegistry([
      new GmailProvider(
        undefined,
        environment.DELIVERY_PROVIDER_SEND_TIMEOUT_MS,
      ),
    ]),
    stateMachine,
    {
      ambiguousRecoveryMs: environment.DELIVERY_AMBIGUOUS_RECOVERY_MS,
      domainLimit: environment.DELIVERY_DOMAIN_RATE_LIMIT,
      domainWindowMs: environment.DELIVERY_DOMAIN_RATE_WINDOW_MS,
      providerLimit: environment.DELIVERY_PROVIDER_RATE_LIMIT,
      providerWindowMs: environment.DELIVERY_PROVIDER_RATE_WINDOW_MS,
    },
  );
  const deliveryWorkers = new DeliveryWorkerRuntime(queues, executor, logger, {
    concurrency: environment.DELIVERY_WORKER_CONCURRENCY,
    prefix: environment.DELIVERY_QUEUE_PREFIX,
  });
  const webhookWorker = new DeliveryWebhookWorker(
    queues,
    repositories,
    unitOfWork,
    stateMachine,
    suppressions,
    environment.DELIVERY_QUEUE_PREFIX,
    environment.DELIVERY_WORKER_CONCURRENCY,
  );
  const poller = new OutboxPoller(
    new OutboxRelay(repositories.outbox, queues, logger, {
      batchSize: environment.DELIVERY_OUTBOX_BATCH_SIZE,
      maximumAttempts: environment.DELIVERY_OUTBOX_MAX_ATTEMPTS,
      maximumBackoffMs: 60_000,
      minimumBackoffMs: 1_000,
    }),
    logger,
    environment.DELIVERY_OUTBOX_POLL_INTERVAL_MS,
  );
  let started = false;

  return {
    close: async () => {
      await poller.close();
      await Promise.all([deliveryWorkers.close(), webhookWorker.close()]);
      await queues.close();
    },
    start: async () => {
      if (started) {
        return;
      }
      started = true;
      await queues.connect();
      poller.start();
    },
  };
};
