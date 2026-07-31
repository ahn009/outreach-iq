import express, { Router, type RequestHandler } from "express";

import { requirePermission } from "../authentication/authentication.middleware.js";
import type {
  DeliveryController,
  DeliveryWebhookController,
} from "./delivery.controller.js";

export interface DeliveryRouterDependencies {
  readonly authenticate: RequestHandler;
  readonly controller: DeliveryController;
  readonly trustedRequest: RequestHandler;
  readonly webhookController: DeliveryWebhookController;
  readonly webhookRateLimit: RequestHandler;
}

export const createDeliveryRouter = (
  dependencies: DeliveryRouterDependencies,
): Router => {
  const router = Router();

  router.post(
    "/webhooks/gmail",
    dependencies.webhookRateLimit,
    dependencies.webhookController.receiveGmail,
  );
  router.get(
    "/unsubscribe/:token",
    dependencies.webhookRateLimit,
    dependencies.webhookController.unsubscribeInformation,
  );
  router.post(
    "/unsubscribe/:token",
    dependencies.webhookRateLimit,
    express.urlencoded({ extended: false, limit: "8kb" }),
    dependencies.webhookController.unsubscribe,
  );

  router.use(dependencies.trustedRequest, dependencies.authenticate);

  router.post(
    "/deliveries/send",
    requirePermission("deliveries.send"),
    dependencies.controller.send,
  );
  router.post(
    "/deliveries/schedule",
    requirePermission("deliveries.send"),
    dependencies.controller.schedule,
  );
  router.post(
    "/deliveries/cancel",
    requirePermission("deliveries.manage"),
    dependencies.controller.cancel,
  );
  router.get(
    "/deliveries",
    requirePermission("deliveries.read"),
    dependencies.controller.list,
  );
  router.get(
    "/deliveries/:id/timeline",
    requirePermission("deliveries.read"),
    dependencies.controller.timeline,
  );
  router.get(
    "/deliveries/:id",
    requirePermission("deliveries.read"),
    dependencies.controller.get,
  );

  router.get(
    "/sender-identities",
    requirePermission("deliveries.read"),
    dependencies.controller.listSenders,
  );
  router.post(
    "/sender-identities",
    requirePermission("delivery_settings.manage"),
    dependencies.controller.createSender,
  );
  router.patch(
    "/sender-identities/:id",
    requirePermission("delivery_settings.manage"),
    dependencies.controller.updateSender,
  );
  router.delete(
    "/sender-identities/:id",
    requirePermission("delivery_settings.manage"),
    dependencies.controller.deleteSender,
  );
  router.post(
    "/sender-identities/:id/gmail/oauth",
    requirePermission("delivery_settings.manage"),
    dependencies.controller.startGmailOAuth,
  );
  router.get(
    "/sender-identities/gmail/oauth/callback",
    requirePermission("delivery_settings.manage"),
    dependencies.controller.completeGmailOAuth,
  );

  router.get(
    "/delivery-settings/compliance",
    requirePermission("deliveries.read"),
    dependencies.controller.getCompliance,
  );
  router.put(
    "/delivery-settings/compliance",
    requirePermission("delivery_settings.manage"),
    dependencies.controller.upsertCompliance,
  );
  router.get(
    "/suppressions",
    requirePermission("deliveries.read"),
    dependencies.controller.listSuppressions,
  );
  router.post(
    "/suppressions",
    requirePermission("delivery_settings.manage"),
    dependencies.controller.addSuppression,
  );
  router.delete(
    "/suppressions/:id",
    requirePermission("delivery_settings.manage"),
    dependencies.controller.removeSuppression,
  );
  router.get(
    "/delivery-webhooks",
    requirePermission("delivery_settings.manage"),
    dependencies.controller.listWebhooks,
  );
  router.get(
    "/delivery-providers/status",
    requirePermission("deliveries.read"),
    dependencies.controller.providerStatus,
  );
  router.get(
    "/delivery-queues/status",
    requirePermission("delivery_settings.manage"),
    dependencies.controller.queueStatus,
  );

  return router;
};
