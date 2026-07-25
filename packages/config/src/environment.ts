import type { z } from "zod";

export const parseEnvironment = <Schema extends z.ZodType>(
  schema: Schema,
  values: Record<string, string | undefined>,
): z.output<Schema> => schema.parse(values);
