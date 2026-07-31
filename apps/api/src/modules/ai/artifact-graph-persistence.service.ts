import {
  type AiArtifact,
  type AiArtifactType,
  type AiRepositories,
  type AiTenantScope,
} from "@outreach-iq/database";
import { z } from "zod";

import type { AgentExecutionResult } from "./agent-runtime.js";
import { AiRuntimeError } from "./ai.errors.js";

const artifactLocatorSchema = z
  .object({
    companyId: z.uuid(),
    contactId: z.uuid().optional(),
  })
  .passthrough();
const jsonObjectSchema = z.record(z.string(), z.json());

export type ArtifactTypeResolver = (agentName: string) => AiArtifactType;

export interface PersistedArtifactGraph {
  readonly artifactsByExecution: ReadonlyMap<string, AiArtifact>;
  readonly orderedResults: readonly AgentExecutionResult[];
  readonly root: AiArtifact;
}

const flattenPostOrder = (
  root: AgentExecutionResult,
): readonly AgentExecutionResult[] => {
  const ordered: AgentExecutionResult[] = [];
  const visited = new Set<string>();
  const visit = (result: AgentExecutionResult): void => {
    if (visited.has(result.execution.id)) return;
    visited.add(result.execution.id);
    result.dependencies.forEach(visit);
    ordered.push(result);
  };
  visit(root);
  return ordered;
};

export class ArtifactGraphPersistenceService {
  public async persist(
    scope: AiTenantScope,
    root: AgentExecutionResult,
    repositories: AiRepositories,
    resolveArtifactType: ArtifactTypeResolver,
  ): Promise<PersistedArtifactGraph> {
    const orderedResults = flattenPostOrder(root);
    const artifactsByExecution = new Map<string, AiArtifact>();
    for (const result of orderedResults) {
      const execution = result.execution;
      const existing = await repositories.artifacts.findByExecutionId(
        scope,
        execution.id,
      );
      if (existing !== null) {
        artifactsByExecution.set(execution.id, existing);
        continue;
      }
      if (
        execution.promptVersionId === null ||
        execution.provider === null ||
        execution.model === null
      ) {
        throw new AiRuntimeError(
          "AI_ARTIFACT_EXECUTION_INCOMPLETE",
          "A completed AI execution is missing provider metadata.",
          "configuration",
          false,
        );
      }
      const locator = artifactLocatorSchema.parse(result.validatedInput);
      const artifact = await repositories.artifacts.create({
        ...scope,
        agentName: execution.agentName,
        agentVersion: execution.agentVersion,
        artifactType: resolveArtifactType(execution.agentName),
        cachedInputTokens: execution.cachedInputTokens,
        companyId: locator.companyId,
        completionTokens: execution.completionTokens,
        contactId: locator.contactId ?? null,
        estimatedCost: execution.estimatedCost,
        executionId: execution.id,
        fallback: result.fallback,
        input: jsonObjectSchema.parse(result.validatedInput),
        latencyMs: execution.latencyMs,
        model: execution.model,
        output: jsonObjectSchema.parse(result.output),
        promptTokens: execution.promptTokens,
        promptVersionId: execution.promptVersionId,
        provider: execution.provider,
        reasoningTokens: execution.reasoningTokens,
        totalTokens: execution.totalTokens,
      });
      await repositories.artifacts.linkEvidence(
        scope,
        artifact.id,
        result.evidenceIds,
      );
      const dependencyArtifactIds = result.dependencies.map((dependency) => {
        const dependencyArtifact = artifactsByExecution.get(
          dependency.execution.id,
        );
        if (dependencyArtifact === undefined) {
          throw new AiRuntimeError(
            "AI_ARTIFACT_DEPENDENCY_MISSING",
            "An AI dependency was not persisted.",
            "configuration",
            false,
          );
        }
        return dependencyArtifact.id;
      });
      await repositories.artifacts.linkDependencies(
        scope,
        artifact.id,
        dependencyArtifactIds,
      );
      artifactsByExecution.set(execution.id, artifact);
    }
    const rootArtifact = artifactsByExecution.get(root.execution.id);
    if (rootArtifact === undefined) {
      throw new AiRuntimeError(
        "AI_ARTIFACT_PERSISTENCE_FAILED",
        "The AI artifact graph could not be persisted.",
        "configuration",
        false,
      );
    }
    return { artifactsByExecution, orderedResults, root: rootArtifact };
  }
}
