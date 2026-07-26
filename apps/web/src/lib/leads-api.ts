import {
  companyResponseSchema,
  contactResponseSchema,
  customFieldResponseSchema,
  importJobResponseSchema,
  importRowResponseSchema,
  leadListResponseSchema,
  pageMetaSchema,
  tagResponseSchema,
  type ApiError,
  type CompanyResponse,
  type ContactResponse,
  type CustomFieldResponse,
  type ImportJobResponse,
  type ImportRowResponse,
  type LeadListResponse,
  type PageMeta,
  type TagResponse,
} from "@outreach-iq/shared-types";
import { z } from "zod";

const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    details: z.array(z.unknown()).optional(),
    message: z.string(),
  }),
});

export class LeadsApiError extends Error {
  public constructor(
    public readonly apiError: ApiError,
    public readonly statusCode: number,
  ) {
    super(apiError.message);
    this.name = "LeadsApiError";
  }
}

export interface PagedResult<Item> {
  readonly items: readonly Item[];
  readonly meta: PageMeta;
}

export interface CreateCompanyCommand {
  readonly name: string;
  readonly domain?: string | null;
  readonly industry?: string | null;
  readonly country?: string | null;
}

export interface CreateContactCommand {
  readonly email?: string | null;
  readonly firstName: string;
  readonly jobTitle?: string | null;
  readonly lastName?: string | null;
}

const baseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

const request = async <Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  init: RequestInit = {},
): Promise<z.output<Schema>> => {
  const isFormData = init.body instanceof FormData;
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(!isFormData && init.body !== undefined
        ? { "content-type": "application/json" }
        : {}),
      ...init.headers,
    },
  });
  const payload: unknown =
    response.status === 204 ? { data: null } : await response.json();
  if (!response.ok) {
    const error = errorEnvelopeSchema.safeParse(payload);
    throw new LeadsApiError(
      error.success
        ? {
            code: error.data.error.code,
            message: error.data.error.message,
            ...(error.data.error.details === undefined
              ? {}
              : { details: error.data.error.details }),
          }
        : {
            code: "INVALID_API_RESPONSE",
            message: "The leads API returned an invalid response.",
          },
      response.status,
    );
  }
  return schema.parse(payload);
};

const pageEnvelope = <Schema extends z.ZodType>(schema: Schema) =>
  z.object({ data: z.array(schema), meta: pageMetaSchema });
const itemEnvelope = <Schema extends z.ZodType>(schema: Schema) =>
  z.object({ data: schema });

const queryString = (
  values: Readonly<Record<string, string | number | undefined>>,
) => {
  const parameters = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && String(value).length > 0) {
      parameters.set(key, String(value));
    }
  }
  const value = parameters.toString();
  return value.length === 0 ? "" : `?${value}`;
};

export const leadsApi = {
  commitImport: async (id: string): Promise<ImportJobResponse> =>
    (
      await request(
        `/imports/${id}/commit`,
        itemEnvelope(importJobResponseSchema),
        { method: "POST" },
      )
    ).data,
  createCompany: async (
    command: CreateCompanyCommand,
  ): Promise<CompanyResponse> =>
    (
      await request("/companies", itemEnvelope(companyResponseSchema), {
        body: JSON.stringify(command),
        method: "POST",
      })
    ).data,
  createContact: async (
    command: CreateContactCommand,
  ): Promise<ContactResponse> =>
    (
      await request("/contacts", itemEnvelope(contactResponseSchema), {
        body: JSON.stringify(command),
        method: "POST",
      })
    ).data,
  createCustomField: async (command: {
    readonly entityType: "company" | "contact";
    readonly isRequired: boolean;
    readonly key: string;
    readonly name: string;
    readonly options: readonly {
      readonly label: string;
      readonly value: string;
    }[];
    readonly position: number;
    readonly type: "text" | "number" | "date" | "boolean" | "url" | "select";
  }): Promise<CustomFieldResponse> =>
    (
      await request("/custom-fields", itemEnvelope(customFieldResponseSchema), {
        body: JSON.stringify(command),
        method: "POST",
      })
    ).data,
  createList: async (
    name: string,
    description: string | null,
  ): Promise<LeadListResponse> =>
    (
      await request("/lists", itemEnvelope(leadListResponseSchema), {
        body: JSON.stringify({ description, name }),
        method: "POST",
      })
    ).data,
  createTag: async (name: string, color: string | null): Promise<TagResponse> =>
    (
      await request("/tags", itemEnvelope(tagResponseSchema), {
        body: JSON.stringify({ color, name }),
        method: "POST",
      })
    ).data,
  getCompany: async (id: string): Promise<CompanyResponse> =>
    (await request(`/companies/${id}`, itemEnvelope(companyResponseSchema)))
      .data,
  getContact: async (id: string): Promise<ContactResponse> =>
    (await request(`/contacts/${id}`, itemEnvelope(contactResponseSchema)))
      .data,
  getImport: async (id: string): Promise<ImportJobResponse> =>
    (await request(`/imports/${id}`, itemEnvelope(importJobResponseSchema)))
      .data,
  inspectImport: async (
    sourceType: "csv" | "xlsx",
    file: File,
  ): Promise<{
    readonly headers: readonly string[];
    readonly worksheet: string | null;
  }> => {
    const form = new FormData();
    form.set("file", file);
    return (
      await request(
        `/imports/inspect/${sourceType}`,
        itemEnvelope(
          z.object({
            headers: z.array(z.string()),
            worksheet: z.string().nullable(),
          }),
        ),
        { body: form, method: "POST" },
      )
    ).data;
  },
  listCompanies: async (input: {
    readonly page?: number;
    readonly search?: string;
  }): Promise<PagedResult<CompanyResponse>> => {
    const result = await request(
      `/companies${queryString(input)}`,
      pageEnvelope(companyResponseSchema),
    );
    return { items: result.data, meta: result.meta };
  },
  listContacts: async (input: {
    readonly page?: number;
    readonly search?: string;
    readonly status?: string;
  }): Promise<PagedResult<ContactResponse>> => {
    const result = await request(
      `/contacts${queryString(input)}`,
      pageEnvelope(contactResponseSchema),
    );
    return { items: result.data, meta: result.meta };
  },
  listCustomFields: async (): Promise<readonly CustomFieldResponse[]> =>
    (
      await request(
        "/custom-fields",
        z.object({ data: z.array(customFieldResponseSchema) }),
      )
    ).data,
  listImportRows: async (
    id: string,
    page = 1,
  ): Promise<PagedResult<ImportRowResponse>> => {
    const result = await request(
      `/imports/${id}/preview?page=${page}`,
      pageEnvelope(importRowResponseSchema),
    );
    return { items: result.data, meta: result.meta };
  },
  listImports: async (page = 1): Promise<PagedResult<ImportJobResponse>> => {
    const result = await request(
      `/imports?page=${page}`,
      pageEnvelope(importJobResponseSchema),
    );
    return { items: result.data, meta: result.meta };
  },
  listLists: async (): Promise<readonly LeadListResponse[]> =>
    (
      await request(
        "/lists",
        z.object({ data: z.array(leadListResponseSchema) }),
      )
    ).data,
  listTags: async (): Promise<readonly TagResponse[]> =>
    (await request("/tags", z.object({ data: z.array(tagResponseSchema) })))
      .data,
  uploadImport: async (
    sourceType: "csv" | "xlsx",
    file: File,
    mapping: Readonly<Record<string, string>>,
  ): Promise<ImportJobResponse> => {
    const form = new FormData();
    form.set("file", file);
    form.set("mapping", JSON.stringify(mapping));
    return (
      await request(
        `/imports/${sourceType}`,
        itemEnvelope(importJobResponseSchema),
        { body: form, method: "POST" },
      )
    ).data;
  },
};
