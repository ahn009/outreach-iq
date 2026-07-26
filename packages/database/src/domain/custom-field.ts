import { z } from "zod";

import { mutableEntityFields } from "./common.js";
import {
  customFieldTypeSchema,
  leadEntityTypeSchema,
  tenantFields,
} from "./lead-common.js";

export const customFieldOptionSchema = z.object({
  label: z.string().trim().min(1).max(100),
  value: z.string().trim().min(1).max(100),
});

export const customFieldSchema = z.object({
  ...mutableEntityFields,
  ...tenantFields,
  entityType: leadEntityTypeSchema,
  isRequired: z.boolean(),
  key: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[a-z][a-z0-9_]*$/),
  name: z.string().trim().min(1).max(150),
  options: z.array(customFieldOptionSchema),
  position: z.int().nonnegative(),
  type: customFieldTypeSchema,
});

export const createCustomFieldSchema = customFieldSchema
  .omit({
    createdAt: true,
    deletedAt: true,
    id: true,
    updatedAt: true,
    version: true,
  })
  .superRefine((value, context) => {
    if (value.type === "select" && value.options.length === 0) {
      context.addIssue({
        code: "custom",
        message: "Select fields require at least one option.",
        path: ["options"],
      });
    }
    if (value.type !== "select" && value.options.length > 0) {
      context.addIssue({
        code: "custom",
        message: "Only select fields may define options.",
        path: ["options"],
      });
    }
  });

export const customFieldValueSchema = z.union([
  z.string(),
  z.number().finite(),
  z.boolean(),
]);

export type CustomField = z.output<typeof customFieldSchema>;
export type CreateCustomFieldInput = z.input<typeof createCustomFieldSchema>;
export type CustomFieldValue = z.output<typeof customFieldValueSchema>;
