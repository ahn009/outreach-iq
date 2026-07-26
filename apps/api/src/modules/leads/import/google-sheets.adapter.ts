import { z } from "zod";

import { ApplicationError } from "../../../shared/errors/application-error.js";
import type {
  GoogleSheetsCredentialProvider,
  GoogleSheetsReader,
  GoogleSheetReadRequest,
  GoogleWorksheet,
  ImportCell,
  ParsedTabularData,
} from "./import.types.js";

const spreadsheetSchema = z.object({
  sheets: z.array(
    z.object({
      properties: z.object({
        gridProperties: z.object({ rowCount: z.number().int().nonnegative() }),
        sheetId: z.number().int(),
        title: z.string(),
      }),
    }),
  ),
});

const valueRangeSchema = z.object({
  values: z
    .array(z.array(z.union([z.string(), z.number(), z.boolean()])))
    .default([]),
});

const escapeWorksheet = (worksheet: string): string =>
  `'${worksheet.replaceAll("'", "''")}'`;

export class EnvironmentGoogleSheetsCredentialProvider implements GoogleSheetsCredentialProvider {
  public constructor(private readonly accessToken: string | undefined) {}

  public getAccessToken(): Promise<string> {
    if (
      this.accessToken === undefined ||
      this.accessToken.trim().length === 0
    ) {
      return Promise.reject(
        new ApplicationError(
          "GOOGLE_SHEETS_NOT_CONFIGURED",
          "Google Sheets credentials are not configured.",
          503,
        ),
      );
    }
    return Promise.resolve(this.accessToken);
  }
}

export class HttpGoogleSheetsReader implements GoogleSheetsReader {
  public constructor(
    private readonly credentials: GoogleSheetsCredentialProvider,
    private readonly fetchImplementation: typeof fetch = fetch,
    private readonly pageSize = 2_000,
  ) {}

  public async listWorksheets(
    spreadsheetId: string,
  ): Promise<readonly GoogleWorksheet[]> {
    const payload = await this.request(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties(sheetId,title,gridProperties.rowCount)`,
    );
    const spreadsheet = spreadsheetSchema.parse(payload);
    return spreadsheet.sheets.map(({ properties }) => ({
      id: properties.sheetId,
      rowCount: properties.gridProperties.rowCount,
      title: properties.title,
    }));
  }

  public async read(
    request: GoogleSheetReadRequest,
  ): Promise<ParsedTabularData> {
    const worksheets = await this.listWorksheets(request.spreadsheetId);
    const worksheet = worksheets.find(
      (candidate) => candidate.title === request.worksheet,
    );
    if (worksheet === undefined) {
      throw new ApplicationError(
        "IMPORT_WORKSHEET_NOT_FOUND",
        "The requested Google worksheet does not exist.",
        422,
      );
    }
    const allRows: ImportCell[][] = [];
    for (let start = 1; start <= worksheet.rowCount; start += this.pageSize) {
      const end = Math.min(start + this.pageSize - 1, worksheet.rowCount);
      const range = `${escapeWorksheet(worksheet.title)}!${start}:${end}`;
      const payload = await this.request(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(request.spreadsheetId)}/values/${encodeURIComponent(range)}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`,
      );
      const page = valueRangeSchema.parse(payload).values;
      allRows.push(...page);
      if (page.length < this.pageSize) {
        break;
      }
    }
    const [headerRow = [], ...dataRows] = allRows;
    const headers = headerRow.map((header) => String(header).trim());
    if (headers.length === 0) {
      throw new ApplicationError(
        "IMPORT_EMPTY",
        "The selected worksheet does not contain headers.",
        422,
      );
    }
    const normalizedHeaders = headers.map((header) =>
      header.toLocaleLowerCase("en"),
    );
    if (new Set(normalizedHeaders).size !== headers.length) {
      throw new ApplicationError(
        "IMPORT_DUPLICATE_HEADER",
        "The selected worksheet contains duplicate headers.",
        422,
      );
    }
    return {
      headers,
      rows: dataRows.map((row) =>
        Object.fromEntries(
          headers.map((header, index) => [header, row[index] ?? null]),
        ),
      ),
      worksheet: worksheet.title,
    };
  }

  private async request(url: string): Promise<unknown> {
    const accessToken = await this.credentials.getAccessToken();
    const response = await this.fetchImplementation(url, {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new ApplicationError(
        "GOOGLE_SHEETS_REQUEST_FAILED",
        "Google Sheets could not be read with the configured credentials.",
        response.status === 404 ? 404 : 502,
      );
    }
    return response.json();
  }
}
