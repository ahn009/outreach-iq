import type { Request, Response } from "express";
import { z } from "zod";

import { ApplicationError } from "../../shared/errors/application-error.js";
import { getRequestMetadata } from "../authentication/authentication.http.js";
import type { AuthenticatedRequestContext } from "../authentication/authentication.types.js";
import type { LeadImportService } from "./import/import.service.js";
import { parseCsv, parseXlsx } from "./import/tabular-parser.js";
import type { LeadManagementService } from "./lead-management.service.js";
import {
  companyCreateRequestSchema,
  companyQuerySchema,
  companyUpdateRequestSchema,
  contactCreateRequestSchema,
  contactQuerySchema,
  contactUpdateRequestSchema,
  columnMappingCreateSchema,
  customFieldCreateRequestSchema,
  customFieldValueRequestSchema,
  googleSheetImportSchema,
  googleWorksheetParametersSchema,
  identifierParametersSchema,
  importListQuerySchema,
  importPreviewQuerySchema,
  importUploadFieldsSchema,
  leadListCreateRequestSchema,
  leadListMemberRequestSchema,
  noteCreateRequestSchema,
  notesQuerySchema,
  tagCreateRequestSchema,
} from "./leads.schemas.js";

const requireContext = (request: Request): AuthenticatedRequestContext => {
  if (request.authentication === undefined) {
    throw new ApplicationError(
      "AUTHENTICATION_REQUIRED",
      "A valid authenticated session is required.",
      401,
    );
  }
  return request.authentication;
};

const requireFile = (request: Request): Express.Multer.File => {
  if (request.file === undefined) {
    throw new ApplicationError(
      "IMPORT_FILE_REQUIRED",
      "A file is required in the multipart field named file.",
      400,
    );
  }
  return request.file;
};

const respondFound = (
  response: Response,
  value: unknown,
  entityName: string,
): void => {
  if (value === null) {
    throw new ApplicationError(
      `${entityName.toUpperCase()}_NOT_FOUND`,
      `${entityName} not found.`,
      404,
    );
  }
  response.status(200).json({ data: value });
};

export class LeadsController {
  public constructor(
    private readonly leads: LeadManagementService,
    private readonly imports: LeadImportService,
  ) {}

  public createCompany = async (request: Request, response: Response) => {
    const data = await this.leads.createCompany(
      companyCreateRequestSchema.parse(request.body),
      requireContext(request),
      getRequestMetadata(request),
    );
    response.status(201).json({ data });
  };

  public listCompanies = async (request: Request, response: Response) => {
    const data = await this.leads.listCompanies(
      companyQuerySchema.parse(request.query),
      requireContext(request),
    );
    response.status(200).json({ data: data.items, meta: data });
  };

  public getCompany = async (request: Request, response: Response) => {
    const { id } = identifierParametersSchema.parse(request.params);
    respondFound(
      response,
      await this.leads.getCompany(id, requireContext(request)),
      "company",
    );
  };

  public updateCompany = async (request: Request, response: Response) => {
    const { id } = identifierParametersSchema.parse(request.params);
    const data = await this.leads.updateCompany(
      id,
      companyUpdateRequestSchema.parse(request.body),
      requireContext(request),
      getRequestMetadata(request),
    );
    response.status(200).json({ data });
  };

  public deleteCompany = async (request: Request, response: Response) => {
    const { id } = identifierParametersSchema.parse(request.params);
    const { version } = z
      .object({ version: z.coerce.number().int().positive() })
      .parse(request.query);
    await this.leads.deleteCompany(
      id,
      version,
      requireContext(request),
      getRequestMetadata(request),
    );
    response.status(204).send();
  };

  public createContact = async (request: Request, response: Response) => {
    const data = await this.leads.createContact(
      contactCreateRequestSchema.parse(request.body),
      requireContext(request),
      getRequestMetadata(request),
    );
    response.status(201).json({ data });
  };

  public listContacts = async (request: Request, response: Response) => {
    const data = await this.leads.listContacts(
      contactQuerySchema.parse(request.query),
      requireContext(request),
    );
    response.status(200).json({ data: data.items, meta: data });
  };

  public getContact = async (request: Request, response: Response) => {
    const { id } = identifierParametersSchema.parse(request.params);
    respondFound(
      response,
      await this.leads.getContact(id, requireContext(request)),
      "contact",
    );
  };

  public updateContact = async (request: Request, response: Response) => {
    const { id } = identifierParametersSchema.parse(request.params);
    const data = await this.leads.updateContact(
      id,
      contactUpdateRequestSchema.parse(request.body),
      requireContext(request),
      getRequestMetadata(request),
    );
    response.status(200).json({ data });
  };

  public deleteContact = async (request: Request, response: Response) => {
    const { id } = identifierParametersSchema.parse(request.params);
    const { version } = z
      .object({ version: z.coerce.number().int().positive() })
      .parse(request.query);
    await this.leads.deleteContact(
      id,
      version,
      requireContext(request),
      getRequestMetadata(request),
    );
    response.status(204).send();
  };

  public createTag = async (request: Request, response: Response) => {
    const data = await this.leads.createTag(
      tagCreateRequestSchema.parse(request.body),
      requireContext(request),
    );
    response.status(201).json({ data });
  };

  public listTags = async (request: Request, response: Response) => {
    response
      .status(200)
      .json({ data: await this.leads.listTags(requireContext(request)) });
  };

  public createList = async (request: Request, response: Response) => {
    const data = await this.leads.createList(
      leadListCreateRequestSchema.parse(request.body),
      requireContext(request),
    );
    response.status(201).json({ data });
  };

  public listLists = async (request: Request, response: Response) => {
    response
      .status(200)
      .json({ data: await this.leads.listLists(requireContext(request)) });
  };

  public addListMember = async (request: Request, response: Response) => {
    const { id } = identifierParametersSchema.parse(request.params);
    const input = leadListMemberRequestSchema.parse(request.body);
    const data = await this.leads.addListMember(
      id,
      input.entityType,
      input.entityId,
      requireContext(request),
    );
    response.status(201).json({ data });
  };

  public createCustomField = async (request: Request, response: Response) => {
    const data = await this.leads.createCustomField(
      customFieldCreateRequestSchema.parse(request.body),
      requireContext(request),
      getRequestMetadata(request),
    );
    response.status(201).json({ data });
  };

  public listCustomFields = async (request: Request, response: Response) => {
    const query = z
      .object({ entityType: z.enum(["company", "contact"]).optional() })
      .parse(request.query);
    response.status(200).json({
      data: await this.leads.listCustomFields(
        requireContext(request),
        query.entityType,
      ),
    });
  };

  public setCustomFieldValue = async (request: Request, response: Response) => {
    const { id } = identifierParametersSchema.parse(request.params);
    const input = customFieldValueRequestSchema.parse(request.body);
    await this.leads.setCustomFieldValue(
      id,
      input.entityType,
      input.entityId,
      input.value,
      requireContext(request),
      getRequestMetadata(request),
    );
    response.status(204).send();
  };

  public createNote = async (request: Request, response: Response) => {
    const input = noteCreateRequestSchema.parse(request.body);
    const data = await this.leads.createNote(
      input.entityType,
      input.entityId,
      input.body,
      requireContext(request),
    );
    response.status(201).json({ data });
  };

  public listNotes = async (request: Request, response: Response) => {
    const input = notesQuerySchema.parse(request.query);
    response.status(200).json({
      data: await this.leads.listNotes(
        input.entityType,
        input.entityId,
        requireContext(request),
      ),
    });
  };

  public previewCsv = async (request: Request, response: Response) => {
    const file = requireFile(request);
    const fields = importUploadFieldsSchema.parse(request.body);
    const data = await parseCsv(file.buffer);
    const result = await this.imports.createPreview(
      {
        data,
        mapping: fields.mapping,
        ...(fields.mappingName === undefined
          ? {}
          : { mappingName: fields.mappingName }),
        sourceMetadata: { mimeType: file.mimetype, size: file.size },
        sourceName: file.originalname,
        sourceType: "csv",
      },
      requireContext(request),
      getRequestMetadata(request),
    );
    response.status(201).json({ data: result });
  };

  public inspectCsv = async (request: Request, response: Response) => {
    const data = await parseCsv(requireFile(request).buffer);
    response.status(200).json({
      data: { headers: data.headers, worksheet: data.worksheet },
    });
  };

  public previewXlsx = async (request: Request, response: Response) => {
    const file = requireFile(request);
    const fields = importUploadFieldsSchema.parse(request.body);
    const data = await parseXlsx(file.buffer, fields.worksheet);
    const result = await this.imports.createPreview(
      {
        data,
        mapping: fields.mapping,
        ...(fields.mappingName === undefined
          ? {}
          : { mappingName: fields.mappingName }),
        sourceMetadata: {
          mimeType: file.mimetype,
          size: file.size,
          worksheet: data.worksheet,
        },
        sourceName: file.originalname,
        sourceType: "xlsx",
      },
      requireContext(request),
      getRequestMetadata(request),
    );
    response.status(201).json({ data: result });
  };

  public inspectXlsx = async (request: Request, response: Response) => {
    const file = requireFile(request);
    const fields = z
      .object({ worksheet: z.string().trim().min(1).max(150).optional() })
      .parse(request.body);
    const data = await parseXlsx(file.buffer, fields.worksheet);
    response.status(200).json({
      data: { headers: data.headers, worksheet: data.worksheet },
    });
  };

  public previewGoogleSheet = async (request: Request, response: Response) => {
    const input = googleSheetImportSchema.parse(request.body);
    const data = await this.imports.previewGoogleSheet(
      {
        mapping: input.mapping,
        ...(input.mappingName === undefined
          ? {}
          : { mappingName: input.mappingName }),
        spreadsheetId: input.spreadsheetId,
        worksheet: input.worksheet,
      },
      requireContext(request),
      getRequestMetadata(request),
    );
    response.status(201).json({ data });
  };

  public listWorksheets = async (request: Request, response: Response) => {
    const { spreadsheetId } = googleWorksheetParametersSchema.parse(
      request.params,
    );
    response.status(200).json({
      data: await this.imports.listWorksheets(spreadsheetId),
    });
  };

  public listImports = async (request: Request, response: Response) => {
    const query = importListQuerySchema.parse(request.query);
    const data = await this.imports.listJobs(
      requireContext(request),
      query.page,
      query.pageSize,
    );
    response.status(200).json({ data: data.items, meta: data });
  };

  public listColumnMappings = async (request: Request, response: Response) => {
    response.status(200).json({
      data: await this.imports.listMappings(requireContext(request)),
    });
  };

  public createColumnMapping = async (request: Request, response: Response) => {
    const input = columnMappingCreateSchema.parse(request.body);
    const data = await this.imports.createMapping(
      input,
      requireContext(request),
    );
    response.status(201).json({ data });
  };

  public getImport = async (request: Request, response: Response) => {
    const { id } = identifierParametersSchema.parse(request.params);
    respondFound(
      response,
      await this.imports.getJob(requireContext(request), id),
      "import",
    );
  };

  public getImportPreview = async (request: Request, response: Response) => {
    const { id } = identifierParametersSchema.parse(request.params);
    const query = importPreviewQuerySchema.parse(request.query);
    const data = await this.imports.listPreview(
      requireContext(request),
      id,
      query.page,
      query.pageSize,
    );
    response.status(200).json({ data: data.items, meta: data });
  };

  public commitImport = async (request: Request, response: Response) => {
    const { id } = identifierParametersSchema.parse(request.params);
    const data = await this.imports.commit(
      id,
      requireContext(request),
      getRequestMetadata(request),
    );
    response.status(200).json({ data });
  };
}
