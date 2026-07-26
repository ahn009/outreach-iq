import type { Prisma } from "../../generated/prisma/client.js";
import type { LeadRepositories } from "../lead-contracts.js";
import { PrismaCompanyRepository } from "./company-repository.js";
import { PrismaContactRepository } from "./contact-repository.js";
import { PrismaCustomFieldRepository } from "./custom-field-repository.js";
import { PrismaImportRepository } from "./import-repository.js";
import { PrismaTaxonomyRepository } from "./taxonomy-repository.js";

export const createLeadRepositories = (
  client: Prisma.TransactionClient,
): LeadRepositories => ({
  companies: new PrismaCompanyRepository(client),
  contacts: new PrismaContactRepository(client),
  customFields: new PrismaCustomFieldRepository(client),
  imports: new PrismaImportRepository(client),
  taxonomy: new PrismaTaxonomyRepository(client),
});
