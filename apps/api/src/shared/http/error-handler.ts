import type { ErrorRequestHandler } from "express";
import multer from "multer";

import type { ErrorResponse } from "@outreach-iq/shared-types";
import {
  OptimisticConcurrencyError,
  RecordNotFoundError,
} from "@outreach-iq/database";
import { ZodError } from "zod";

import { ApplicationError } from "../errors/application-error.js";
import { AiRuntimeError } from "../../modules/ai/ai.errors.js";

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

  if (error instanceof AiRuntimeError) {
    const statusByKind = {
      cancelled: 409,
      configuration: 503,
      provider: 502,
      rate_limit: 429,
      refusal: 422,
      timeout: 504,
      validation: 422,
    } as const;
    const body: ErrorResponse = {
      error: {
        code: error.code,
        message: error.message,
      },
    };
    response.status(statusByKind[error.kind]).json(body);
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

  if (error instanceof multer.MulterError) {
    const body: ErrorResponse = {
      error: {
        code:
          error.code === "LIMIT_FILE_SIZE"
            ? "IMPORT_FILE_TOO_LARGE"
            : "IMPORT_MULTIPART_INVALID",
        message:
          error.code === "LIMIT_FILE_SIZE"
            ? "The uploaded import file exceeds the configured size limit."
            : "The multipart import request is invalid.",
      },
    };
    response.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json(body);
    return;
  }

  if (
    error instanceof OptimisticConcurrencyError ||
    error instanceof RecordNotFoundError
  ) {
    const body: ErrorResponse = {
      error: {
        code:
          error instanceof OptimisticConcurrencyError
            ? "VERSION_CONFLICT"
            : "RESOURCE_NOT_FOUND",
        message: error.message,
      },
    };
    response
      .status(error instanceof OptimisticConcurrencyError ? 409 : 404)
      .json(body);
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
