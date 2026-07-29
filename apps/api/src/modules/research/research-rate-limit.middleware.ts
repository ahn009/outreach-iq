import type { NextFunction, Request, RequestHandler, Response } from "express";

import { ApplicationError } from "../../shared/errors/application-error.js";

interface Counter {
  count: number;
  resetAt: number;
}

export const createResearchRateLimit = (
  maximumRequests: number,
  windowMs: number,
): RequestHandler => {
  const counters = new Map<string, Counter>();
  return (request: Request, _response: Response, next: NextFunction): void => {
    const authentication = request.authentication;
    if (authentication === undefined) {
      next(
        new ApplicationError(
          "AUTHENTICATION_REQUIRED",
          "A valid authenticated session is required.",
          401,
        ),
      );
      return;
    }
    const now = Date.now();
    if (counters.size >= 10_000) {
      for (const [candidateKey, counter] of counters) {
        if (counter.resetAt <= now) counters.delete(candidateKey);
      }
    }
    const key = [
      authentication.organization.id,
      authentication.workspace.id,
      authentication.user.id,
    ].join(":");
    const existing = counters.get(key);
    if (existing === undefined || existing.resetAt <= now) {
      counters.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (existing.count >= maximumRequests) {
      next(
        new ApplicationError(
          "RESEARCH_RATE_LIMITED",
          "Too many research jobs were requested. Try again later.",
          429,
        ),
      );
      return;
    }
    existing.count += 1;
    next();
  };
};
