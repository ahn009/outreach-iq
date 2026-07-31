import { createHash } from "node:crypto";

import type {
  AiPrompt,
  AiPromptRepository,
  AiPromptVariable,
  AiPromptVersion,
  AiTenantScope,
  Prisma,
} from "@outreach-iq/database";

import { AiRuntimeError } from "./ai.errors.js";

export interface PromptDefinition {
  readonly content: string;
  readonly description: string;
  readonly key: string;
  readonly metadata: Prisma.JsonObject;
  readonly name: string;
  readonly outputSchema: Prisma.JsonObject;
  readonly variables: readonly AiPromptVariable[];
  readonly versionTag: string;
}

export interface PromptWithHistory {
  readonly prompt: AiPrompt;
  readonly versions: readonly AiPromptVersion[];
}

const hashPrompt = (content: string): string =>
  createHash("sha256").update(content, "utf8").digest("hex");

export class PromptRegistry {
  private readonly definitions = new Map<string, PromptDefinition>();

  public constructor(private readonly repository: AiPromptRepository) {}

  public register(definition: PromptDefinition): void {
    if (this.definitions.has(definition.key)) {
      throw new AiRuntimeError(
        "AI_PROMPT_DUPLICATE",
        `Prompt ${definition.key} is already registered.`,
        "configuration",
        false,
      );
    }
    this.definitions.set(definition.key, definition);
  }

  public async synchronize(
    scope: AiTenantScope,
    createdByUserId: string | null,
  ): Promise<void> {
    for (const definition of this.definitions.values()) {
      let prompt = await this.repository.findByKey(scope, definition.key);
      if (prompt === null) {
        try {
          prompt = await this.repository.create({
            ...scope,
            active: true,
            description: definition.description,
            key: definition.key,
            name: definition.name,
          });
        } catch (error: unknown) {
          prompt = await this.repository.findByKey(scope, definition.key);
          if (prompt === null) throw error;
        }
      }
      const existing = await this.repository.findVersionByTag(
        scope,
        prompt.id,
        definition.versionTag,
      );
      if (existing === null) {
        try {
          await this.repository.createVersion({
            ...scope,
            content: definition.content,
            contentHash: hashPrompt(definition.content),
            createdByUserId,
            metadata: { ...definition.metadata },
            outputSchema: { ...definition.outputSchema },
            promptId: prompt.id,
            variables: definition.variables,
            versionTag: definition.versionTag,
          });
        } catch (error: unknown) {
          const concurrentlyCreated = await this.repository.findVersionByTag(
            scope,
            prompt.id,
            definition.versionTag,
          );
          if (concurrentlyCreated === null) throw error;
        }
      } else if (existing.contentHash !== hashPrompt(definition.content)) {
        throw new AiRuntimeError(
          "AI_PROMPT_VERSION_CONFLICT",
          `Prompt ${definition.key} changed without a new version tag.`,
          "configuration",
          false,
        );
      }
    }
  }

  public async getVersion(
    scope: AiTenantScope,
    key: string,
    versionTag: string,
  ): Promise<AiPromptVersion> {
    const prompt = await this.repository.findByKey(scope, key);
    if (prompt === null) {
      throw new AiRuntimeError(
        "AI_PROMPT_NOT_FOUND",
        `Prompt ${key} is not registered for this workspace.`,
        "configuration",
        false,
      );
    }
    const version = await this.repository.findVersionByTag(
      scope,
      prompt.id,
      versionTag,
    );
    if (version === null) {
      throw new AiRuntimeError(
        "AI_PROMPT_VERSION_NOT_FOUND",
        `Prompt ${key} version ${versionTag} is not registered.`,
        "configuration",
        false,
      );
    }
    return version;
  }

  public async list(
    scope: AiTenantScope,
  ): Promise<readonly PromptWithHistory[]> {
    const prompts = await this.repository.list(scope);
    return Promise.all(
      prompts.map(async (prompt) => ({
        prompt,
        versions: await this.repository.listVersions(scope, prompt.id),
      })),
    );
  }

  public async findVersionById(
    scope: AiTenantScope,
    id: string,
  ): Promise<AiPromptVersion | null> {
    return this.repository.findVersionById(scope, id);
  }
}
