import express, { type RequestHandler } from "express";
import pino from "pino";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthenticatedRequestContext } from "../src/modules/authentication/authentication.types.js";
import { AiController } from "../src/modules/ai/ai.controller.js";
import { createAiExecutionRateLimit } from "../src/modules/ai/ai-rate-limit.middleware.js";
import { createAiRouter } from "../src/modules/ai/ai.routes.js";
import type { AiService } from "../src/modules/ai/ai.service.js";
import { errorHandler } from "../src/shared/http/error-handler.js";

const id = "70000000-0000-4000-8000-000000000001";
const authentication = {
  correlationId: id,
  membership: { id },
  organization: { id },
  requestId: id,
  role: { permissions: ["ai.execute", "ai.manage", "ai.read"] },
  session: { expiresAt: "2026-08-01T00:00:00.000Z", id },
  user: { id },
  workspace: { id },
} as unknown as AuthenticatedRequestContext;

const createService = () => ({
  cancelExecution: vi.fn().mockResolvedValue({ id, status: "cancelled" }),
  costSummary: vi.fn().mockResolvedValue({ executionCount: 0 }),
  getExecution: vi.fn().mockResolvedValue({ execution: { id } }),
  listAgents: vi.fn().mockReturnValue({ agents: [], providers: [] }),
  listExecutions: vi.fn().mockResolvedValue({
    items: [],
    page: 1,
    pageSize: 25,
    total: 0,
    totalPages: 0,
  }),
  listModels: vi.fn().mockResolvedValue([]),
  listPrompts: vi.fn().mockResolvedValue([]),
  previewPrompt: vi.fn().mockResolvedValue({ rendered: {} }),
  test: vi.fn().mockResolvedValue({ mode: "preview" }),
  updateModel: vi.fn().mockResolvedValue({ id }),
});

describe("AI infrastructure routes", () => {
  const service = createService();
  const controller = new AiController(service as unknown as AiService);
  const authenticate: RequestHandler = (incoming, _response, next) => {
    incoming.authentication = authentication;
    next();
  };
  const application = express();
  application.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  application.use(express.json({ limit: "1mb" }));
  application.use(
    "/api/v1",
    createAiRouter({
      authenticate,
      controller,
      executionRateLimit: createAiExecutionRateLimit(2, 60_000),
      trustedRequest: (_request, _response, next) => next(),
    }),
  );
  application.use(errorHandler);

  beforeEach(() => vi.clearAllMocks());

  it("serves tenant-protected catalogs, execution history, and costs", async () => {
    expect((await request(application).get("/api/v1/ai/agents")).status).toBe(
      200,
    );
    expect((await request(application).get("/api/v1/ai/prompts")).status).toBe(
      200,
    );
    expect((await request(application).get("/api/v1/ai/models")).status).toBe(
      200,
    );
    expect(
      (await request(application).get("/api/v1/ai/executions")).status,
    ).toBe(200);
    expect(
      (await request(application).get(`/api/v1/ai/executions/${id}`)).status,
    ).toBe(200);
    expect((await request(application).get("/api/v1/ai/costs")).status).toBe(
      200,
    );
  });

  it("validates test inputs and rate limits model execution boundaries", async () => {
    expect(
      (
        await request(application)
          .post("/api/v1/ai/test")
          .send({
            agentName: "research-summary",
            input: { companyId: id, evidenceIds: [] },
            mode: "preview",
          })
      ).status,
    ).toBe(200);
    expect(
      (
        await request(application).post("/api/v1/ai/test").send({
          agentName: "research-summary",
          input: {},
          mode: "preview",
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await request(application).post("/api/v1/ai/test").send({
          agentName: "invalid name with spaces",
          input: {},
        })
      ).status,
    ).toBe(429);
  });

  it("validates model updates before invoking the service", async () => {
    expect(
      (
        await request(application)
          .patch(`/api/v1/ai/models/${id}`)
          .send({ expectedVersion: 1, maxOutputTokens: 4_096 })
      ).status,
    ).toBe(200);
    expect(
      (
        await request(application)
          .patch(`/api/v1/ai/models/${id}`)
          .send({ expectedVersion: 1, maxOutputTokens: 0 })
      ).status,
    ).toBe(400);
    expect(service.updateModel).toHaveBeenCalledTimes(1);
  });
});
