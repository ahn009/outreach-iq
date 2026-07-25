import pino from "pino";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { buildApplication } from "../src/app.js";

const healthResponseSchema = z.object({
  data: z.object({
    service: z.literal("@outreach-iq/api"),
    status: z.literal("healthy"),
    timestamp: z.string(),
    uptimeSeconds: z.number(),
    version: z.literal("0.1.0"),
  }),
});

const application = buildApplication({
  logger: pino({ level: "silent" }),
});

describe("health routes", () => {
  it("returns the API health snapshot", async () => {
    const response = await request(application).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.headers["x-request-id"]).toEqual(expect.any(String));
    expect(healthResponseSchema.parse(response.body)).toMatchObject({
      data: {
        service: "@outreach-iq/api",
        status: "healthy",
        version: "0.1.0",
      },
    });
  });

  it("returns the readiness status", async () => {
    const response = await request(application).get("/api/v1/ready");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: {
        status: "ready",
      },
    });
  });

  it("uses the standard error envelope for unknown routes", async () => {
    const response = await request(application).get("/api/v1/unknown");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: "ROUTE_NOT_FOUND",
        message: "Route GET /api/v1/unknown was not found.",
      },
    });
  });
});
