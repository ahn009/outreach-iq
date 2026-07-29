import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type { ResearchRepositories } from "../research-contracts.js";
import {
  PrismaResearchJobRepository,
  PrismaResearchProfileRepository,
  PrismaResearchRecordRepository,
  PrismaResearchSourceRepository,
} from "./research-repository.js";

export const createResearchRepositories = (
  client: Prisma.TransactionClient | PrismaClient,
): ResearchRepositories => ({
  jobs: new PrismaResearchJobRepository(client),
  profiles: new PrismaResearchProfileRepository(client),
  records: new PrismaResearchRecordRepository(client),
  sources: new PrismaResearchSourceRepository(client),
});
