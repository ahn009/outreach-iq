import {
  createFoundationRepositories,
  createLeadRepositories,
  PrismaLeadUnitOfWork,
  type PrismaClient,
} from "@outreach-iq/database";
import type { RequestHandler, Router } from "express";

import {
  environment as defaultEnvironment,
  type ServerEnvironment,
} from "../../config/environment.js";
import { LeadAuditService } from "./lead-audit.service.js";
import { LeadsController } from "./leads.controller.js";
import {
  EnvironmentGoogleSheetsCredentialProvider,
  HttpGoogleSheetsReader,
} from "./import/google-sheets.adapter.js";
import { LeadImportService } from "./import/import.service.js";
import { LeadManagementService } from "./lead-management.service.js";
import { createLeadsRouter } from "./leads.routes.js";

export interface LeadsModuleAuthentication {
  readonly authenticate: RequestHandler;
  readonly trustedRequest: RequestHandler;
}

export const createLeadsModule = (
  client: PrismaClient,
  authentication: LeadsModuleAuthentication,
  environment: ServerEnvironment = defaultEnvironment,
): Router => {
  const repositories = createLeadRepositories(client);
  const foundation = createFoundationRepositories(client);
  const audit = new LeadAuditService(foundation.auditLogs);
  const credentialProvider = new EnvironmentGoogleSheetsCredentialProvider(
    environment.GOOGLE_SHEETS_ACCESS_TOKEN,
  );
  const controller = new LeadsController(
    new LeadManagementService(repositories, audit),
    new LeadImportService(
      repositories,
      new PrismaLeadUnitOfWork(client),
      new HttpGoogleSheetsReader(credentialProvider),
      audit,
    ),
  );
  return createLeadsRouter({
    ...authentication,
    controller,
    maxImportFileBytes: environment.LEAD_IMPORT_MAX_FILE_BYTES,
  });
};
