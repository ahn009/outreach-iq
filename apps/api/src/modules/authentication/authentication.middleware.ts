import { createHash } from "node:crypto";

import {
  type AuthenticationRateLimitRepository,
  type IdentityRepository,
  type Permission,
} from "@outreach-iq/database";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { z } from "zod";

import type { ServerEnvironment } from "../../config/environment.js";
import { ApplicationError } from "../../shared/errors/application-error.js";
import type { AuthenticationGateway } from "./authentication.gateway.js";
import { getRequestMetadata, toWebHeaders } from "./authentication.http.js";
import { hasPermission } from "./authentication.types.js";

const rateLimitIdentitySchema = z
  .object({
    email: z.string().optional(),
  })
  .passthrough();

export const createAuthenticationMiddleware = (
  gateway: AuthenticationGateway,
  identityRepository: IdentityRepository,
): RequestHandler => {
  return async (
    request: Request,
    _response: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const sessionContext = await gateway.getSession(toWebHeaders(request));

      if (sessionContext === null) {
        next(
          new ApplicationError(
            "AUTHENTICATION_REQUIRED",
            "A valid authenticated session is required.",
            401,
          ),
        );
        return;
      }

      if (
        sessionContext.session.activeOrganizationId === null ||
        sessionContext.session.activeWorkspaceId === null
      ) {
        next(
          new ApplicationError(
            "TENANT_CONTEXT_REQUIRED",
            "An active organization, workspace, and membership are required.",
            403,
          ),
        );
        return;
      }

      const tenant = await identityRepository.resolveTenantContext(
        sessionContext.user.id,
        sessionContext.session.activeOrganizationId,
        sessionContext.session.activeWorkspaceId,
      );

      if (tenant === null) {
        next(
          new ApplicationError(
            "TENANT_CONTEXT_REQUIRED",
            "An active organization, workspace, and membership are required.",
            403,
          ),
        );
        return;
      }

      const metadata = getRequestMetadata(request);
      request.authentication = {
        ...tenant,
        correlationId: metadata.correlationId,
        requestId: metadata.requestId,
        session: {
          expiresAt: sessionContext.session.expiresAt.toISOString(),
          id: sessionContext.session.id,
        },
      };
      next();
    } catch (error: unknown) {
      next(error);
    }
  };
};

export const requirePermission = (permission: Permission): RequestHandler => {
  return (request, _response, next): void => {
    if (
      request.authentication === undefined ||
      !hasPermission(request.authentication, permission)
    ) {
      next(
        new ApplicationError(
          "AUTHORIZATION_DENIED",
          "You do not have permission to perform this action.",
          403,
        ),
      );
      return;
    }

    next();
  };
};

export const createTrustedRequestMiddleware = (
  environment: ServerEnvironment,
): RequestHandler => {
  const trustedOrigins = new Set(environment.CORS_ORIGINS);

  return (request, _response, next): void => {
    if (["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      next();
      return;
    }

    const origin = request.header("origin");
    const fetchSite = request.header("sec-fetch-site");
    const isAllowed =
      (origin !== undefined && trustedOrigins.has(origin)) ||
      (origin === undefined && fetchSite !== "cross-site");

    if (!isAllowed) {
      next(
        new ApplicationError(
          "UNTRUSTED_REQUEST_ORIGIN",
          "The request origin is not trusted.",
          403,
        ),
      );
      return;
    }

    next();
  };
};

export const createAuthenticationRateLimitMiddleware = (
  repository: AuthenticationRateLimitRepository,
  environment: ServerEnvironment,
): RequestHandler => {
  return async (request, response, next): Promise<void> => {
    try {
      const parsedBody = rateLimitIdentitySchema.safeParse(request.body);
      const email =
        parsedBody.success && parsedBody.data.email !== undefined
          ? parsedBody.data.email.trim().toLowerCase()
          : "";
      const expressIpAddress = request.ip?.trim();
      const clientAddress =
        expressIpAddress === undefined || expressIpAddress.length === 0
          ? (request.socket.remoteAddress?.trim() ?? "unknown")
          : expressIpAddress;
      const identities = [
        `ip:${clientAddress}`,
        ...(email.length === 0 ? [] : [`email:${email}`]),
      ];
      const decisions = await Promise.all(
        identities.map((identity) =>
          repository.consume(
            createHash("sha256")
              .update(`${request.path}:${identity}`)
              .digest("hex"),
            environment.AUTH_RATE_LIMIT_MAX,
            environment.AUTH_RATE_LIMIT_WINDOW_SECONDS * 1_000,
          ),
        ),
      );
      const allowed = decisions.every((decision) => decision.allowed);
      const remaining = Math.min(
        ...decisions.map((decision) => decision.remaining),
      );
      const retryAfterSeconds = Math.max(
        ...decisions.map((decision) => decision.retryAfterSeconds),
      );

      response.setHeader("x-ratelimit-limit", environment.AUTH_RATE_LIMIT_MAX);
      response.setHeader("x-ratelimit-remaining", remaining);

      if (!allowed) {
        response.setHeader("retry-after", retryAfterSeconds);
        next(
          new ApplicationError(
            "AUTHENTICATION_RATE_LIMITED",
            "Too many authentication attempts. Try again later.",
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
