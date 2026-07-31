import {
  deliveryListQuerySchema as domainDeliveryListQuerySchema,
  emailProviderSchema,
  senderIdentityStatusSchema,
  suppressionReasonSchema,
} from "@outreach-iq/database";
import { z } from "zod";

const timezoneSchema = z.string().trim().min(1).max(100);
const expectedVersionSchema = z.number().int().positive();

export const deliveryParametersSchema = z.object({ id: z.uuid() }).strict();

export const senderIdentityParametersSchema = z
  .object({ id: z.uuid() })
  .strict();

export const deliveryListRequestSchema = z
  .object({
    contactId: z.uuid().optional(),
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
    senderIdentityId: z.uuid().optional(),
    status: domainDeliveryListQuerySchema.shape.status,
  })
  .strict();

const businessHoursSchema = z
  .object({
    endHour: z.number().int().min(1).max(24),
    startHour: z.number().int().min(0).max(23),
    weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
  })
  .strict();

const randomDelaySchema = z
  .object({
    maximumSeconds: z.number().int().min(0).max(3_600),
    minimumSeconds: z.number().int().min(0).max(3_600),
  })
  .strict();

const deliveryPlanBaseSchema = z
  .object({
    businessHours: businessHoursSchema.optional(),
    draftId: z.uuid(),
    idempotencyKey: z
      .string()
      .trim()
      .min(8)
      .max(200)
      .regex(/^[A-Za-z0-9._-]+$/u),
    randomDelay: randomDelaySchema.optional(),
    requestedFor: z.coerce.date().optional(),
    senderIdentityId: z.uuid(),
    timezone: timezoneSchema,
  })
  .strict();

export const immediateDeliverySchema = deliveryPlanBaseSchema
  .omit({ businessHours: true, requestedFor: true })
  .extend({ mode: z.literal("immediate").default("immediate") });

export const scheduledDeliverySchema = deliveryPlanBaseSchema
  .extend({
    mode: z.enum(["scheduled", "business_hours"]),
    requestedFor: z.coerce.date(),
  })
  .superRefine((value, context) => {
    if (value.mode === "business_hours" && value.businessHours === undefined) {
      context.addIssue({
        code: "custom",
        message: "Business hours are required for business-hours scheduling.",
        path: ["businessHours"],
      });
    }
  });

export const cancelDeliverySchema = z
  .object({
    expectedVersion: expectedVersionSchema,
    id: z.uuid(),
  })
  .strict();

export const senderIdentityCreateSchema = z
  .object({
    dailyQuota: z.number().int().min(1).max(100_000),
    displayName: z.string().trim().min(1).max(255),
    email: z.email().max(320),
    hourlyQuota: z.number().int().min(1).max(10_000),
    provider: emailProviderSchema.default("gmail"),
    signature: z.string().trim().min(1).max(20_000).nullable().default(null),
    timezone: timezoneSchema,
  })
  .strict()
  .refine((value) => value.hourlyQuota <= value.dailyQuota, {
    message: "Hourly quota cannot exceed daily quota.",
    path: ["hourlyQuota"],
  });

export const senderIdentityUpdateSchema = z
  .object({
    dailyQuota: z.number().int().min(1).max(100_000).optional(),
    displayName: z.string().trim().min(1).max(255).optional(),
    expectedVersion: expectedVersionSchema,
    hourlyQuota: z.number().int().min(1).max(10_000).optional(),
    signature: z.string().trim().min(1).max(20_000).nullable().optional(),
    status: senderIdentityStatusSchema.optional(),
    timezone: timezoneSchema.optional(),
  })
  .strict();

export const expectedVersionRequestSchema = z
  .object({ expectedVersion: expectedVersionSchema })
  .strict();

export const complianceProfileSchema = z
  .object({
    companyName: z.string().trim().min(1).max(255),
    expectedVersion: expectedVersionSchema.nullable().default(null),
    isEnabled: z.boolean().default(true),
    postalAddress: z.string().trim().min(1).max(2_000),
    unsubscribeText: z.string().trim().min(1).max(500),
  })
  .strict();

export const suppressionCreateSchema = z
  .object({
    email: z.email().max(320),
    notes: z.string().trim().min(1).max(4_000).nullable().default(null),
    reason: suppressionReasonSchema.default("manual"),
  })
  .strict();

export const gmailOAuthStartSchema = z
  .object({
    returnPath: z
      .string()
      .trim()
      .startsWith("/")
      .max(500)
      .default("/sender-identities"),
  })
  .strict();

export const gmailOAuthCallbackSchema = z
  .object({
    code: z.string().trim().min(1).max(4_096),
    state: z.string().trim().min(32).max(512),
  })
  .strict();

export const webhookListRequestSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export const unsubscribeParametersSchema = z
  .object({
    token: z
      .string()
      .trim()
      .length(43)
      .regex(/^[A-Za-z0-9_-]+$/u),
  })
  .strict();

export const unsubscribeRequestSchema = z
  .object({
    "List-Unsubscribe": z.literal("One-Click").optional(),
  })
  .passthrough();
