import type { ErrorRequestHandler } from "express";

import type { ErrorResponse } from "@outreach-iq/shared-types";
import { ZodError } from "zod";

import { ApplicationError } from "../errors/application-error.js";

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  request,
  response,
  _next,
) => {
  if (error instanceof ApplicationError) {
    const body: ErrorResponse = {
      error: {
        code: error.code,
        message: error.message,
        ...(error.details === undefined ? {} : { details: error.details }),
      },
    };

    response.status(error.statusCode).json(body);
    return;
  }

  if (error instanceof ZodError) {
    const body: ErrorResponse = {
      error: {
        code: "VALIDATION_FAILED",
        details: error.issues.map((issue) => ({
          message: issue.message,
          path: issue.path,
        })),
        message: "The request payload is invalid.",
      },
    };

    response.status(400).json(body);
    return;
  }

  request.log.error({ err: error }, "Unhandled application error");

  const body: ErrorResponse = {
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred.",
    },
  };

  response.status(500).json(body);
};
