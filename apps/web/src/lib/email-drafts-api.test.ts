import { afterEach, describe, expect, it, vi } from "vitest";

import { emailDraftsApi } from "./email-drafts-api";

const id = "70000000-0000-4000-8000-000000000001";
const otherId = "70000000-0000-4000-8000-000000000002";
const timestamp = "2026-07-30T00:00:00.000Z";
const draft = {
  companyId: otherId,
  contactId: otherId,
  createdAt: timestamp,
  createdByUserId: null,
  currentVersionNumber: 1,
  id,
  organizationId: otherId,
  status: "draft",
  strategyArtifactId: otherId,
  updatedAt: timestamp,
  version: 1,
  workspaceId: otherId,
};
const version = {
  cachedInputTokens: 0,
  completionTokens: 10,
  createdAt: timestamp,
  draftId: id,
  estimatedCost: 0.001,
  id: otherId,
  organizationId: otherId,
  promptTokens: 20,
  reasoningTokens: 0,
  selectedCtaRank: 1,
  selectedOpeningRank: 1,
  selectedSubjectRank: 1,
  totalLatencyMs: 10,
  totalTokens: 30,
  versionNumber: 1,
  workspaceId: otherId,
};
const versionDetail = {
  ...version,
  artifacts: [],
  evidenceIds: [],
  prompts: [],
};

afterEach(() => vi.unstubAllGlobals());

describe("email drafts API client", () => {
  it("validates queue, detail, immutable versions, generation, and transitions", async () => {
    const fetchMock = vi.fn(
      (input: string | URL | Request, init?: RequestInit) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        let payload: unknown;
        if (url.endsWith("/email-drafts?page=1")) {
          payload = {
            data: [draft],
            meta: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
          };
        } else if (url.endsWith(`/email-drafts/${id}/versions/1`)) {
          payload = { data: versionDetail };
        } else if (
          url.endsWith(`/email-drafts/${id}`) &&
          (init?.method ?? "GET") === "GET"
        ) {
          payload = {
            data: {
              ...draft,
              currentVersion: versionDetail,
              lifecycle: [],
              versions: [version],
            },
          };
        } else {
          payload = { data: draft };
        }
        return Promise.resolve(
          new Response(JSON.stringify(payload), {
            headers: { "content-type": "application/json" },
            status: url.includes("fail") ? 422 : 200,
          }),
        );
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(emailDraftsApi.list()).resolves.toMatchObject({
      items: [expect.objectContaining({ id })],
    });
    await expect(emailDraftsApi.get(id)).resolves.toMatchObject({
      currentVersion: { versionNumber: 1 },
    });
    await expect(emailDraftsApi.getVersion(id, 1)).resolves.toMatchObject({
      versionNumber: 1,
    });
    await expect(emailDraftsApi.generate(otherId)).resolves.toMatchObject({
      id,
    });
    await expect(emailDraftsApi.regenerate(id, 1)).resolves.toMatchObject({
      id,
    });
    await expect(
      emailDraftsApi.transition(id, "review", 1, "Ready."),
    ).resolves.toMatchObject({ id });

    const requestBodies = fetchMock.mock.calls
      .map(([, init]) => init?.body)
      .filter((body): body is string => typeof body === "string");
    expect(
      requestBodies.some((body) => body.includes("strategyArtifactId")),
    ).toBe(true);
    expect(requestBodies.some((body) => body.includes('"prompt"'))).toBe(false);
  });

  it("rejects malformed responses and surfaces safe server messages", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: { id: "invalid" } }), {
          headers: { "content-type": "application/json" },
          status: 200,
        }),
      ),
    );
    await expect(emailDraftsApi.get(id)).rejects.toThrow();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: "EMAIL_DRAFT_QUALITY_GATE_FAILED",
              message: "Quality gate failed.",
            },
          }),
          { headers: { "content-type": "application/json" }, status: 422 },
        ),
      ),
    );
    await expect(
      emailDraftsApi.transition(id, "approve", 1, null),
    ).rejects.toThrow("Quality gate failed.");
  });
});
