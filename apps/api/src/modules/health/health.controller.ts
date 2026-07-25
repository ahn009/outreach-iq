import type { RequestHandler } from "express";

import type { SuccessResponse } from "@outreach-iq/shared-types";

import type { HealthService, HealthSnapshot } from "./health.service.js";

export class HealthController {
  public constructor(private readonly healthService: HealthService) {}

  public health: RequestHandler<
    Record<string, never>,
    SuccessResponse<HealthSnapshot>
  > = (_request, response) => {
    response.status(200).json({
      data: this.healthService.getHealth(),
    });
  };

  public readiness: RequestHandler<
    Record<string, never>,
    SuccessResponse<{ readonly status: "ready" }>
  > = (_request, response) => {
    response.status(200).json({
      data: {
        status: "ready",
      },
    });
  };
}
