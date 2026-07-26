import { Router, type RequestHandler } from "express";
import multer from "multer";

import { requirePermission } from "../authentication/authentication.middleware.js";
import type { LeadsController } from "./leads.controller.js";

export interface LeadsRouterDependencies {
  readonly authenticate: RequestHandler;
  readonly controller: LeadsController;
  readonly maxImportFileBytes: number;
  readonly trustedRequest: RequestHandler;
}

export const createLeadsRouter = (
  dependencies: LeadsRouterDependencies,
): Router => {
  const router = Router();
  const upload = multer({
    limits: {
      fieldNameSize: 100,
      fields: 4,
      fileSize: dependencies.maxImportFileBytes,
      files: 1,
      parts: 5,
    },
    storage: multer.memoryStorage(),
  });

  router.use(dependencies.trustedRequest, dependencies.authenticate);

  router.get(
    "/companies",
    requirePermission("leads.read"),
    dependencies.controller.listCompanies,
  );
  router.post(
    "/companies",
    requirePermission("leads.manage"),
    dependencies.controller.createCompany,
  );
  router.get(
    "/companies/:id",
    requirePermission("leads.read"),
    dependencies.controller.getCompany,
  );
  router.patch(
    "/companies/:id",
    requirePermission("leads.manage"),
    dependencies.controller.updateCompany,
  );
  router.delete(
    "/companies/:id",
    requirePermission("leads.manage"),
    dependencies.controller.deleteCompany,
  );

  router.get(
    "/contacts",
    requirePermission("leads.read"),
    dependencies.controller.listContacts,
  );
  router.post(
    "/contacts",
    requirePermission("leads.manage"),
    dependencies.controller.createContact,
  );
  router.get(
    "/contacts/:id",
    requirePermission("leads.read"),
    dependencies.controller.getContact,
  );
  router.patch(
    "/contacts/:id",
    requirePermission("leads.manage"),
    dependencies.controller.updateContact,
  );
  router.delete(
    "/contacts/:id",
    requirePermission("leads.manage"),
    dependencies.controller.deleteContact,
  );

  router.get(
    "/tags",
    requirePermission("leads.read"),
    dependencies.controller.listTags,
  );
  router.post(
    "/tags",
    requirePermission("leads.manage"),
    dependencies.controller.createTag,
  );
  router.get(
    "/lists",
    requirePermission("leads.read"),
    dependencies.controller.listLists,
  );
  router.post(
    "/lists",
    requirePermission("leads.manage"),
    dependencies.controller.createList,
  );
  router.post(
    "/lists/:id/members",
    requirePermission("leads.manage"),
    dependencies.controller.addListMember,
  );
  router.get(
    "/notes",
    requirePermission("leads.read"),
    dependencies.controller.listNotes,
  );
  router.post(
    "/notes",
    requirePermission("leads.manage"),
    dependencies.controller.createNote,
  );

  router.get(
    "/custom-fields",
    requirePermission("leads.read"),
    dependencies.controller.listCustomFields,
  );
  router.post(
    "/custom-fields",
    requirePermission("custom_fields.manage"),
    dependencies.controller.createCustomField,
  );
  router.put(
    "/custom-fields/:id/value",
    requirePermission("custom_fields.manage"),
    dependencies.controller.setCustomFieldValue,
  );

  router.get(
    "/imports",
    requirePermission("leads.read"),
    dependencies.controller.listImports,
  );
  router.get(
    "/column-mappings",
    requirePermission("leads.read"),
    dependencies.controller.listColumnMappings,
  );
  router.post(
    "/column-mappings",
    requirePermission("imports.manage"),
    dependencies.controller.createColumnMapping,
  );
  router.get(
    "/imports/google-sheet/:spreadsheetId/worksheets",
    requirePermission("imports.manage"),
    dependencies.controller.listWorksheets,
  );
  router.post(
    "/imports/csv",
    requirePermission("imports.manage"),
    upload.single("file"),
    dependencies.controller.previewCsv,
  );
  router.post(
    "/imports/xlsx",
    requirePermission("imports.manage"),
    upload.single("file"),
    dependencies.controller.previewXlsx,
  );
  router.post(
    "/imports/inspect/csv",
    requirePermission("imports.manage"),
    upload.single("file"),
    dependencies.controller.inspectCsv,
  );
  router.post(
    "/imports/inspect/xlsx",
    requirePermission("imports.manage"),
    upload.single("file"),
    dependencies.controller.inspectXlsx,
  );
  router.post(
    "/imports/google-sheet",
    requirePermission("imports.manage"),
    dependencies.controller.previewGoogleSheet,
  );
  router.get(
    "/imports/:id",
    requirePermission("leads.read"),
    dependencies.controller.getImport,
  );
  router.get(
    "/imports/:id/preview",
    requirePermission("leads.read"),
    dependencies.controller.getImportPreview,
  );
  router.post(
    "/imports/:id/commit",
    requirePermission("imports.manage"),
    dependencies.controller.commitImport,
  );

  return router;
};
