import express, { type RequestHandler } from "express";
import pino from "pino";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthenticatedRequestContext } from "../src/modules/authentication/authentication.types.js";
import { createAiExecutionRateLimit } from "../src/modules/ai/ai-rate-limit.middleware.js";
import { BusinessIntelligenceController } from "../src/modules/ai/business-intelligence/business-intelligence.controller.js";
import { createBusinessIntelligenceRouter } from "../src/modules/ai/business-intelligence/business-intelligence.routes.js";
import type { BusinessIntelligenceService } from "../src/modules/ai/business-intelligence/business-intelligence.service.js";
import { errorHandler } from "../src/shared/http/error-handler.js";

const id = "70000000-0000-4000-8000-000000000001";
const evidenceId = "70000000-0000-4000-8000-000000000002";
const authentication = {
  correlationId: id,
  membership: { id },
  organization: { id },
  requestId: id,
  role: { permissions: ["ai.execute", "ai.read"] },
  session: { expiresAt: "2026-08-01T00:00:00.000Z", id },
  user: { id },
  workspace: { id },
} as unknown as AuthenticatedRequestContext;

const artifact = {
  agentName: "company-profile",
  artifactType: "company_profile",
  companyId: id,
  evidenceIds: [evidenceId],
  id,
};

const createService = () => ({
  findById: vi.fn().mockResolvedValue(artifact),
  findLatest: vi.fn().mockResolvedValue(artifact),
  listHistory: vi.fn().mockResolvedValue({
    items: [artifact],
    page: 1,
    pageSize: 25,
    total: 1,
    totalPages: 1,
  }),
  run: vi.fn().mockResolvedValue(artifact),
});

describe("business intelligence routes", () => {
  const service = createService();
  const controller = new BusinessIntelligenceController(
    service as unknown as BusinessIntelligenceService,
  );
  const authenticate: RequestHandler = (incoming, _response, next) => {
    incoming.authentication =
      incoming.headers["x-test-role"] === "reader"
        ? ({
            ...authentication,
            role: { permissions: ["ai.read"] },
          } as unknown as AuthenticatedRequestContext)
        : authentication;
    next();
  };
  const application = express();
  application.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  application.use(express.json({ limit: "1mb" }));
  application.use(
    "/api/v1",
    createBusinessIntelligenceRouter({
      authenticate,
      controller,
      executionRateLimit: createAiExecutionRateLimit(20, 60_000),
      trustedRequest: (_request, _response, next) => next(),
    }),
  );
  application.use(errorHandler);

  beforeEach(() => vi.clearAllMocks());

  it("returns tenant-scoped latest artifacts and append-only history", async () => {
    const latest = await request(application).get(
      `/api/v1/ai/company-profile/${id}`,
    );
    const history = await request(application).get(
      `/api/v1/ai/intelligence/${id}/history`,
    );
    expect(latest.status).toBe(200);
    expect(latest.body).toEqual({ data: artifact });
    expect(history.status).toBe(200);
    const historyBody: unknown = history.body;
    expect(historyBody).toMatchObject({
      meta: { total: 1, totalPages: 1 },
    });
    expect(service.findLatest).toHaveBeenCalledWith(
      id,
      "company_profile",
      undefined,
      authentication,
    );
  });

  it("validates execution input before invoking the agent service", async () => {
    const valid = await request(application)
      .post("/api/v1/ai/run/company-profile")
      .send({ companyId: id, evidenceIds: [evidenceId] });
    const invalid = await request(application)
      .post("/api/v1/ai/run/company-profile")
      .send({
        companyId: id,
        evidenceIds: [],
        rawWebsite: "https://evil.test",
      });
    expect(valid.status).toBe(201);
    expect(invalid.status).toBe(400);
    expect(service.run).toHaveBeenCalledTimes(1);
  });

  it("denies execution to roles without the ai.execute permission", async () => {
    const response = await request(application)
      .post("/api/v1/ai/run/opportunities")
      .set("x-test-role", "reader")
      .send({ companyId: id, evidenceIds: [evidenceId] });
    expect(response.status).toBe(403);
    expect(service.run).not.toHaveBeenCalled();
  });
});
