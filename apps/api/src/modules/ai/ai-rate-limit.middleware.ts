import type { NextFunction, Request, RequestHandler, Response } from "express";

import { ApplicationError } from "../../shared/errors/application-error.js";

interface Counter {
  count: number;
  resetAt: number;
}

export const createAiExecutionRateLimit = (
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
      for (const [key, counter] of counters) {
        if (counter.resetAt <= now) counters.delete(key);
      }
    }
    const key = [
      authentication.organization.id,
      authentication.workspace.id,
      authentication.user.id,
    ].join(":");
    const current = counters.get(key);
    if (current === undefined || current.resetAt <= now) {
      counters.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (current.count >= maximumRequests) {
      next(
        new ApplicationError(
          "AI_EXECUTION_RATE_LIMITED",
          "Too many AI test executions were requested. Try again later.",
          429,
        ),
      );
      return;
    }
    current.count += 1;
    next();
  };
};
