import { Readable } from "node:stream";

import { parse } from "csv-parse";
import readExcelFile from "read-excel-file/node";

import { ApplicationError } from "../../../shared/errors/application-error.js";
import type {
  ImportCell,
  ImportSourceRow,
  ParsedTabularData,
} from "./import.types.js";

const MAX_IMPORT_ROWS = 25_000;
const MAX_IMPORT_COLUMNS = 200;

const decodeUtf8 = (buffer: Buffer): string => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    throw new ApplicationError(
      "IMPORT_ENCODING_INVALID",
      "The uploaded CSV must use valid UTF-8 encoding.",
      422,
    );
  }
};

const normalizeHeader = (value: ImportCell, column: number): string => {
  const header = String(value ?? "")
    .replace(/^\uFEFF/, "")
    .trim();
  if (header.length === 0) {
    throw new ApplicationError(
      "IMPORT_HEADER_EMPTY",
      `Column ${column + 1} has an empty header.`,
      422,
    );
  }
  return header;
};

const validateHeaders = (values: readonly ImportCell[]): readonly string[] => {
  if (values.length === 0 || values.length > MAX_IMPORT_COLUMNS) {
    throw new ApplicationError(
      "IMPORT_HEADERS_INVALID",
      `Imports require between 1 and ${MAX_IMPORT_COLUMNS} columns.`,
      422,
    );
  }
  const headers = values.map(normalizeHeader);
  const normalized = headers.map((header) => header.toLocaleLowerCase("en"));
  const duplicate = normalized.find(
    (header, index) => normalized.indexOf(header) !== index,
  );
  if (duplicate !== undefined) {
    throw new ApplicationError(
      "IMPORT_DUPLICATE_HEADER",
      `The header "${headers[normalized.indexOf(duplicate)]}" occurs more than once.`,
      422,
    );
  }
  return headers;
};

const toRows = (
  rawRows: readonly (readonly ImportCell[])[],
  worksheet: string | null,
): ParsedTabularData => {
  if (rawRows.length === 0) {
    throw new ApplicationError(
      "IMPORT_EMPTY",
      "The import source does not contain a header row.",
      422,
    );
  }
  if (rawRows.length - 1 > MAX_IMPORT_ROWS) {
    throw new ApplicationError(
      "IMPORT_ROW_LIMIT_EXCEEDED",
      `Imports are limited to ${MAX_IMPORT_ROWS} data rows.`,
      413,
    );
  }
  const headers = validateHeaders(rawRows[0] ?? []);
  const rows: ImportSourceRow[] = rawRows
    .slice(1)
    .map((values) =>
      Object.fromEntries(
        headers.map((header, index) => [header, values[index] ?? null]),
      ),
    );
  return { headers, rows, worksheet };
};

export const parseCsv = async (buffer: Buffer): Promise<ParsedTabularData> => {
  const parser = Readable.from([decodeUtf8(buffer)]).pipe(
    parse({
      bom: true,
      relax_column_count: false,
      skip_empty_lines: true,
      trim: true,
    }),
  );
  const rows: ImportCell[][] = [];
  for await (const record of parser) {
    if (!Array.isArray(record)) {
      throw new ApplicationError(
        "IMPORT_CSV_INVALID",
        "The CSV parser returned an invalid record.",
        422,
      );
    }
    rows.push(
      record.map((value: unknown) =>
        typeof value === "string" ? value : String(value),
      ),
    );
    if (rows.length - 1 > MAX_IMPORT_ROWS) {
      throw new ApplicationError(
        "IMPORT_ROW_LIMIT_EXCEEDED",
        `Imports are limited to ${MAX_IMPORT_ROWS} data rows.`,
        413,
      );
    }
  }
  return toRows(rows, null);
};

export const parseXlsx = async (
  buffer: Buffer,
  worksheet?: string,
): Promise<ParsedTabularData> => {
  const sheets = await readExcelFile(Readable.from(buffer));
  const selected =
    worksheet === undefined
      ? sheets[0]
      : sheets.find((sheet) => sheet.sheet === worksheet);
  if (selected === undefined) {
    throw new ApplicationError(
      "IMPORT_WORKSHEET_NOT_FOUND",
      "The requested worksheet does not exist.",
      422,
    );
  }
  const rows = selected.data.map((row) =>
    row.map((cell): ImportCell => {
      if (
        cell === null ||
        typeof cell === "string" ||
        typeof cell === "number" ||
        typeof cell === "boolean" ||
        cell instanceof Date
      ) {
        return cell;
      }
      return String(cell);
    }),
  );
  return toRows(rows, selected.sheet);
};
