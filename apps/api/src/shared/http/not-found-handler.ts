import type { RequestHandler } from "express";

import { ApplicationError } from "../errors/application-error.js";

export const notFoundHandler: RequestHandler = (request, _response, next) => {
  next(
    new ApplicationError(
      "ROUTE_NOT_FOUND",
      `Route ${request.method} ${request.path} was not found.`,
      404,
    ),
  );
};
