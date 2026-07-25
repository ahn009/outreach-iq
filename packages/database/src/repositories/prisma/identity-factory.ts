import type { Prisma } from "../../generated/prisma/client.js";
import type { IdentityRepositories } from "../identity-contracts.js";
import { PrismaAuthenticationRateLimitRepository } from "./auth-rate-limit-repository.js";
import { PrismaIdentityRepository } from "./identity-repository.js";

export const createIdentityRepositories = (
  client: Prisma.TransactionClient,
): IdentityRepositories => ({
  identity: new PrismaIdentityRepository(client),
  rateLimits: new PrismaAuthenticationRateLimitRepository(client),
});
