import express, { type RequestHandler } from "express";
import pino from "pino";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthenticatedRequestContext } from "../src/modules/authentication/authentication.types.js";
import { ResearchController } from "../src/modules/research/research.controller.js";
import { createResearchRateLimit } from "../src/modules/research/research-rate-limit.middleware.js";
import { createResearchRouter } from "../src/modules/research/research.routes.js";
import type { ResearchService } from "../src/modules/research/research.service.js";
import { errorHandler } from "../src/shared/http/error-handler.js";

const id = "70000000-0000-4000-8000-000000000001";
const authentication = {
  correlationId: id,
  membership: { id },
  organization: { id },
  requestId: id,
  role: { permissions: ["research.read", "research.manage"] },
  session: { expiresAt: "2026-08-01T00:00:00.000Z", id },
  user: { id },
  workspace: { id },
} as unknown as AuthenticatedRequestContext;

const createService = () => ({
  createJob: vi.fn().mockResolvedValue({ id, status: "completed" }),
  getEvidence: vi.fn().mockResolvedValue({ id }),
  getJob: vi.fn().mockResolvedValue({ job: { id } }),
  getProfile: vi.fn().mockResolvedValue({ profile: { id } }),
  getSnapshot: vi.fn().mockResolvedValue({ id }),
  getSource: vi.fn().mockResolvedValue({ id }),
  listJobs: vi.fn().mockResolvedValue({
    items: [],
    page: 1,
    pageSize: 25,
    total: 0,
    totalPages: 0,
  }),
});

describe("research routes", () => {
  const service = createService();
  const controller = new ResearchController(
    service as unknown as ResearchService,
  );
  const authenticate: RequestHandler = (incoming, _response, next) => {
    incoming.authentication = authentication;
    next();
  };
  const application = express();
  application.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  application.use(express.json());
  application.use(
    "/api/v1",
    createResearchRouter({
      authenticate,
      controller,
      createJobRateLimit: createResearchRateLimit(3, 60_000),
      trustedRequest: (_request, _response, next) => next(),
    }),
  );
  application.use(errorHandler);

  beforeEach(() => vi.clearAllMocks());

  it("validates and serves every tenant-protected research endpoint", async () => {
    expect(
      (
        await request(application)
          .post("/api/v1/research/jobs")
          .send({ companyId: id, maxSources: 4 })
      ).status,
    ).toBe(201);
    expect(
      (await request(application).get("/api/v1/research/jobs")).status,
    ).toBe(200);
    expect(
      (await request(application).get(`/api/v1/research/jobs/${id}`)).status,
    ).toBe(200);
    expect(
      (await request(application).get(`/api/v1/research/profiles/${id}`))
        .status,
    ).toBe(200);
    expect(
      (await request(application).get(`/api/v1/research/snapshots/${id}`))
        .status,
    ).toBe(200);
    expect(
      (await request(application).get(`/api/v1/research/evidence/${id}`))
        .status,
    ).toBe(200);
    expect(
      (await request(application).get(`/api/v1/research/sources/${id}`)).status,
    ).toBe(200);
    expect(service.createJob).toHaveBeenCalledTimes(1);
    expect(vi.mocked(service.createJob).mock.calls[0]?.[0]).toEqual({
      companyId: id,
      maxSources: 4,
    });
    expect(vi.mocked(service.createJob).mock.calls[0]?.[1]).toBe(
      authentication,
    );
  });

  it("rejects invalid input and rate limits expensive collection", async () => {
    expect(
      (
        await request(application)
          .post("/api/v1/research/jobs")
          .send({ companyId: "invalid", maxSources: 100 })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(application)
          .post("/api/v1/research/jobs")
          .send({ companyId: id })
      ).status,
    ).toBe(201);
    expect(
      (
        await request(application)
          .post("/api/v1/research/jobs")
          .send({ companyId: id })
      ).status,
    ).toBe(429);
  });
});
