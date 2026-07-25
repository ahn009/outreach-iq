import { z } from "zod";

import {
  entityIdSchema,
  jsonValueSchema,
  keySchema,
  mutableEntityFields,
} from "./common.js";

export const settingSchema = z.object({
  ...mutableEntityFields,
  key: keySchema,
  organizationId: entityIdSchema,
  value: jsonValueSchema,
  workspaceId: entityIdSchema.nullable(),
});

export const createSettingSchema = settingSchema
  .pick({
    key: true,
    organizationId: true,
    value: true,
    workspaceId: true,
  })
  .extend({
    workspaceId: entityIdSchema.nullable().default(null),
  });

export type Setting = z.output<typeof settingSchema>;
export type CreateSettingInput = z.input<typeof createSettingSchema>;
