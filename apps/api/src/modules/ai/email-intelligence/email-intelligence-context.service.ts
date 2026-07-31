import {
  type AiArtifact,
  type AiArtifactRepository,
  type AiArtifactReviewRepository,
  type AiTenantScope,
} from "@outreach-iq/database";
import { z } from "zod";

import { AiRuntimeError } from "../ai.errors.js";

const objectSchema = z.record(z.string(), z.json());

export interface ApprovedEmailIntelligenceContext {
  readonly companyId: string;
  readonly contactId: string;
  readonly evidenceIds: readonly string[];
  readonly strategyArtifactId: string;
  readonly upstreamArtifacts: Readonly<
    Record<
      string,
      {
        readonly artifactId: string;
        readonly artifactType: string;
        readonly output: Readonly<Record<string, unknown>>;
      }
    >
  >;
}

export class EmailIntelligenceContextService {
  public constructor(
    private readonly artifacts: AiArtifactRepository,
    private readonly reviews: AiArtifactReviewRepository,
  ) {}

  public async load(
    scope: AiTenantScope,
    strategyArtifactId: string,
  ): Promise<ApprovedEmailIntelligenceContext> {
    const strategy = await this.artifacts.findById(scope, strategyArtifactId);
    if (
      strategy === null ||
      strategy.artifactType !== "outreach_strategy" ||
      strategy.contactId === null
    ) {
      throw new AiRuntimeError(
        "EMAIL_STRATEGY_NOT_FOUND",
        "An eligible outreach strategy was not found in this tenant.",
        "validation",
        false,
      );
    }
    const review = await this.reviews.findLatest(scope, strategy.id);
    if (review?.decision !== "approved") {
      throw new AiRuntimeError(
        "EMAIL_STRATEGY_NOT_APPROVED",
        "The outreach strategy must be approved before draft generation.",
        "validation",
        false,
      );
    }
    const graph = await this.loadGraph(scope, strategy);
    const evidenceIds = new Set<string>();
    const upstreamArtifacts: Record<
      string,
      {
        artifactId: string;
        artifactType: string;
        output: Readonly<Record<string, unknown>>;
      }
    > = {};
    for (const artifact of graph) {
      const ids = await this.artifacts.listEvidenceIds(scope, artifact.id);
      ids.forEach((id) => evidenceIds.add(id));
      upstreamArtifacts[artifact.agentName] = {
        artifactId: artifact.id,
        artifactType: artifact.artifactType,
        output: objectSchema.parse(artifact.output),
      };
    }
    if (evidenceIds.size === 0) {
      throw new AiRuntimeError(
        "EMAIL_STRATEGY_EVIDENCE_MISSING",
        "The approved strategy graph has no evidence references.",
        "validation",
        false,
      );
    }
    return {
      companyId: strategy.companyId,
      contactId: strategy.contactId,
      evidenceIds: [...evidenceIds],
      strategyArtifactId: strategy.id,
      upstreamArtifacts,
    };
  }

  private async loadGraph(
    scope: AiTenantScope,
    root: AiArtifact,
  ): Promise<readonly AiArtifact[]> {
    const found = new Map<string, AiArtifact>([[root.id, root]]);
    let frontier: readonly string[] = [root.id];
    while (frontier.length > 0) {
      const dependencyIds = [
        ...new Set(
          (
            await Promise.all(
              frontier.map((id) => this.artifacts.listDependencyIds(scope, id)),
            )
          ).flat(),
        ),
      ].filter((id) => !found.has(id));
      if (dependencyIds.length === 0) break;
      const dependencies = await this.artifacts.findByIds(scope, dependencyIds);
      if (dependencies.length !== dependencyIds.length) {
        throw new AiRuntimeError(
          "EMAIL_STRATEGY_GRAPH_INCOMPLETE",
          "The approved strategy dependency graph is incomplete.",
          "validation",
          false,
        );
      }
      dependencies.forEach((artifact) => found.set(artifact.id, artifact));
      frontier = dependencyIds;
    }
    return [...found.values()];
  }
}
