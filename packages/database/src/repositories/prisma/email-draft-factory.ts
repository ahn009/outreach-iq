import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type { EmailDraftRepositories } from "../email-draft-contracts.js";
import {
  PrismaEmailDraftLifecycleRepository,
  PrismaEmailDraftRepository,
  PrismaEmailDraftVersionRepository,
} from "./email-draft-repository.js";

export const createEmailDraftRepositories = (
  client: Prisma.TransactionClient | PrismaClient,
): EmailDraftRepositories => ({
  drafts: new PrismaEmailDraftRepository(client),
  lifecycle: new PrismaEmailDraftLifecycleRepository(client),
  versions: new PrismaEmailDraftVersionRepository(client),
});
