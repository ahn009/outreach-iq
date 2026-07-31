import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type { AiRepositories } from "../ai-contracts.js";
import {
  PrismaAiArtifactRepository,
  PrismaAiArtifactReviewRepository,
  PrismaAiExecutionRepository,
  PrismaAiMemoryRepository,
  PrismaAiModelRouteRepository,
  PrismaAiPromptRepository,
} from "./ai-repository.js";

export const createAiRepositories = (
  client: Prisma.TransactionClient | PrismaClient,
): AiRepositories => ({
  artifacts: new PrismaAiArtifactRepository(client),
  artifactReviews: new PrismaAiArtifactReviewRepository(client),
  executions: new PrismaAiExecutionRepository(client),
  memory: new PrismaAiMemoryRepository(client),
  modelRoutes: new PrismaAiModelRouteRepository(client),
  prompts: new PrismaAiPromptRepository(client),
});
