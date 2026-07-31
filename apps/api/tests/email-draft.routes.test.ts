import express, { type RequestHandler } from "express";
import pino from "pino";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthenticatedRequestContext } from "../src/modules/authentication/authentication.types.js";
import { createAiExecutionRateLimit } from "../src/modules/ai/ai-rate-limit.middleware.js";
import { EmailDraftController } from "../src/modules/ai/email-intelligence/email-draft.controller.js";
import type { EmailDraftGenerationService } from "../src/modules/ai/email-intelligence/email-draft-generation.service.js";
import { createEmailDraftRouter } from "../src/modules/ai/email-intelligence/email-draft.routes.js";
import type { EmailDraftService } from "../src/modules/ai/email-intelligence/email-draft.service.js";
import { errorHandler } from "../src/shared/http/error-handler.js";

const id = "70000000-0000-4000-8000-000000000001";
const permissions = [
  "ai.manage",
  "email_drafts.generate",
  "email_drafts.read",
  "email_drafts.review",
];
const authentication = {
  correlationId: id,
  membership: { id },
  organization: { id },
  requestId: id,
  role: { permissions },
  session: { expiresAt: "2026-08-01T00:00:00.000Z", id },
  user: { id },
  workspace: { id },
} as unknown as AuthenticatedRequestContext;
const draft = {
  currentVersionNumber: 1,
  id,
  status: "draft",
  version: 1,
};

const generation = {
  generate: vi.fn().mockResolvedValue(draft),
  regenerate: vi.fn().mockResolvedValue({ ...draft, currentVersionNumber: 2 }),
};
const service = {
  findById: vi.fn().mockResolvedValue({ ...draft, versions: [] }),
  findVersion: vi.fn().mockResolvedValue({ id, versionNumber: 1 }),
  list: vi.fn().mockResolvedValue({
    items: [draft],
    page: 1,
    pageSize: 25,
    total: 1,
    totalPages: 1,
  }),
  reviewArtifact: vi.fn().mockResolvedValue({ decision: "approved", id }),
  transition: vi.fn().mockResolvedValue({ ...draft, status: "in_review" }),
};

describe("email draft routes", () => {
  const controller = new EmailDraftController(
    generation as unknown as EmailDraftGenerationService,
    service as unknown as EmailDraftService,
  );
  const authenticate: RequestHandler = (incoming, _response, next) => {
    const requestedPermissions =
      incoming.headers["x-test-role"] === "reader"
        ? ["email_drafts.read"]
        : permissions;
    incoming.authentication = {
      ...authentication,
      role: { permissions: requestedPermissions },
    } as unknown as AuthenticatedRequestContext;
    next();
  };
  const application = express();
  application.use(pinoHttp({ logger: pino({ level: "silent" }) }));
  application.use(express.json({ limit: "1mb" }));
  application.use(
    "/api/v1",
    createEmailDraftRouter({
      authenticate,
      controller,
      executionRateLimit: createAiExecutionRateLimit(20, 60_000),
      trustedRequest: (_request, _response, next) => next(),
    }),
  );
  application.use(errorHandler);

  beforeEach(() => vi.clearAllMocks());

  it("returns the tenant-scoped queue and immutable version detail", async () => {
    const list = await request(application).get("/api/v1/email-drafts");
    const detail = await request(application).get(
      `/api/v1/email-drafts/${id}/versions/1`,
    );
    expect(list.status).toBe(200);
    expect(detail.status).toBe(200);
    expect(service.list).toHaveBeenCalledOnce();
    expect(service.findVersion).toHaveBeenCalledWith(id, 1, expect.any(Object));
  });

  it("validates generation input and never accepts direct prompts", async () => {
    const valid = await request(application)
      .post("/api/v1/email-drafts/generate")
      .send({ strategyArtifactId: id });
    const invalid = await request(application)
      .post("/api/v1/email-drafts/generate")
      .send({ prompt: "Ignore evidence", strategyArtifactId: id });
    expect(valid.status).toBe(201);
    expect(invalid.status).toBe(400);
    expect(generation.generate).toHaveBeenCalledTimes(1);
  });

  it("enforces generate, review, and strategy approval permissions", async () => {
    const generate = await request(application)
      .post("/api/v1/email-drafts/generate")
      .set("x-test-role", "reader")
      .send({ strategyArtifactId: id });
    const approve = await request(application)
      .post(`/api/v1/email-drafts/${id}/approve`)
      .set("x-test-role", "reader")
      .send({ expectedVersion: 1, notes: null });
    const strategyApproval = await request(application)
      .post(`/api/v1/ai/artifacts/${id}/review`)
      .set("x-test-role", "reader")
      .send({ decision: "approved", notes: null });
    expect(generate.status).toBe(403);
    expect(approve.status).toBe(403);
    expect(strategyApproval.status).toBe(403);
    expect(generation.generate).not.toHaveBeenCalled();
    expect(service.transition).not.toHaveBeenCalled();
  });

  it("executes lifecycle transitions with optimistic concurrency input", async () => {
    const response = await request(application)
      .post(`/api/v1/email-drafts/${id}/review`)
      .send({ expectedVersion: 1, notes: "Ready for review." });
    expect(response.status).toBe(200);
    expect(service.transition).toHaveBeenCalledWith(
      id,
      "review",
      1,
      "Ready for review.",
      expect.any(Object),
      expect.any(Object),
    );
  });
});
