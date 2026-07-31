import { createHash } from "node:crypto";

import type { AuthenticationRateLimitRepository } from "@outreach-iq/database";
import type { RequestHandler } from "express";

import { ApplicationError } from "../../shared/errors/application-error.js";

export const createDeliveryWebhookRateLimit = (
  repository: AuthenticationRateLimitRepository,
  maximumRequests: number,
  windowMs: number,
): RequestHandler => {
  return async (request, response, next): Promise<void> => {
    try {
      const address =
        request.ip?.trim() || request.socket.remoteAddress?.trim() || "unknown";
      const key = createHash("sha256")
        .update(`delivery-webhook:${request.path}:${address}`, "utf8")
        .digest("hex");
      const decision = await repository.consume(key, maximumRequests, windowMs);
      response.setHeader("x-ratelimit-limit", maximumRequests);
      response.setHeader("x-ratelimit-remaining", decision.remaining);
      if (!decision.allowed) {
        response.setHeader("retry-after", decision.retryAfterSeconds);
        next(
          new ApplicationError(
            "DELIVERY_WEBHOOK_RATE_LIMITED",
            "Too many webhook requests. Try again later.",
            429,
          ),
        );
        return;
      }
      next();
    } catch (error: unknown) {
      next(error);
    }
  };
};
