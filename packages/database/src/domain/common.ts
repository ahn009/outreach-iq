import { z } from "zod";

export const entityIdSchema = z.uuid();

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const keySchema = z
  .string()
  .trim()
  .min(1)
  .max(150)
  .regex(/^[a-z][a-z0-9_.:-]*$/);

export const jsonValueSchema = z.json();
export const jsonObjectSchema = z.record(z.string(), jsonValueSchema);

export const mutableEntityFields = {
  createdAt: z.date(),
  deletedAt: z.date().nullable(),
  id: entityIdSchema,
  updatedAt: z.date(),
  version: z.int().positive(),
} as const;

export const immutableEntityFields = {
  createdAt: z.date(),
  id: entityIdSchema,
} as const;
