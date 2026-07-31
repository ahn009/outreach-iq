import { afterEach, describe, expect, it, vi } from "vitest";

import { aiApi } from "./ai-api";

afterEach(() => vi.unstubAllGlobals());

describe("AI API client", () => {
  it("validates the agent catalog response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              agents: [
                {
                  approvalStatus: "not_required",
                  dependencies: [],
                  description: "Evidence summary",
                  estimatedCostUsd: 0.01,
                  name: "research-summary",
                  producedOutputs: ["summary"],
                  requiredInputs: ["companyId", "evidenceIds"],
                  retryPolicy: {
                    baseDelayMs: 100,
                    maxAttempts: 3,
                    maxDelayMs: 1_000,
                    validationRetries: 1,
                  },
                  supportedModels: ["gpt-5.6-terra"],
                  timeoutMs: 30_000,
                  version: "1.0.0",
                },
              ],
              providers: [{ provider: "openai", ready: false }],
            },
          }),
          { headers: { "content-type": "application/json" }, status: 200 },
        ),
      ),
    );
    const result = await aiApi.listAgents();
    expect(result.agents[0]?.name).toBe("research-summary");
    expect(result.providers[0]?.ready).toBe(false);
  });

  it("rejects malformed server responses and surfaces safe API errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: { agents: "invalid" } }), {
          headers: { "content-type": "application/json" },
          status: 200,
        }),
      ),
    );
    await expect(aiApi.listAgents()).rejects.toThrow();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: "AI_EXECUTION_DISABLED", message: "Disabled." },
          }),
          { headers: { "content-type": "application/json" }, status: 503 },
        ),
      ),
    );
    await expect(
      aiApi.test({ agentName: "research-summary", input: {}, mode: "execute" }),
    ).rejects.toThrow("Disabled.");
  });

  it("validates intelligence artifact provenance", async () => {
    const id = "70000000-0000-4000-8000-000000000001";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              agentName: "company-profile",
              agentVersion: "1.0.0",
              artifactType: "company_profile",
              cachedInputTokens: 0,
              companyId: id,
              completionTokens: 10,
              contactId: null,
              createdAt: "2026-07-30T00:00:00.000Z",
              dependencyArtifactIds: [],
              estimatedCost: 0.001,
              evidenceIds: [id],
              executionId: id,
              fallback: false,
              id,
              input: { companyId: id, evidenceIds: [id] },
              latencyMs: 10,
              model: "gpt-5.6-terra",
              output: { analysisStatus: "complete" },
              promptTokens: 20,
              promptVersionId: id,
              provider: "openai",
              reasoningTokens: 0,
              totalTokens: 30,
            },
          }),
          { headers: { "content-type": "application/json" }, status: 200 },
        ),
      ),
    );
    const artifact = await aiApi.getLatestArtifact(id, "company-profile");
    expect(artifact).toMatchObject({
      artifactType: "company_profile",
      evidenceIds: [id],
    });
  });
});
