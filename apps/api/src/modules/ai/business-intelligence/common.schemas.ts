import { z } from "zod";

export const analysisStatusSchema = z.enum([
  "complete",
  "partial",
  "insufficient_evidence",
]);

export const companyEvidenceInputSchema = z
  .object({
    companyId: z.uuid(),
    evidenceIds: z.array(z.uuid()).min(1).max(100),
  })
  .strict();

export const serviceCatalogItemSchema = z
  .object({
    description: z.string().trim().min(1).max(2_000),
    id: z.string().trim().min(1).max(100),
    name: z.string().trim().min(1).max(200),
    outcomes: z.array(z.string().trim().min(1).max(500)).min(1).max(20),
  })
  .strict();

export const offerMatchingInputSchema = companyEvidenceInputSchema
  .extend({
    serviceCatalog: z.array(serviceCatalogItemSchema).min(1).max(30),
  })
  .strict();

export const contactPersonaInputSchema = companyEvidenceInputSchema
  .extend({
    contactId: z.uuid(),
  })
  .strict();

export const outreachStrategyInputSchema = contactPersonaInputSchema
  .extend({
    serviceCatalog: z.array(serviceCatalogItemSchema).min(1).max(30),
  })
  .strict();

export const evidenceClaimSchema = <ValueSchema extends z.ZodType>(
  valueSchema: ValueSchema,
) =>
  z
    .object({
      confidence: z.number().min(0).max(1),
      evidenceIds: z.array(z.uuid()).max(20),
      value: valueSchema.nullable(),
    })
    .strict()
    .superRefine((claim, context) => {
      const claimValue: unknown = Reflect.get(claim, "value");
      if (claimValue === null) {
        if (claim.confidence !== 0 || claim.evidenceIds.length !== 0) {
          context.addIssue({
            code: "custom",
            message:
              "Unknown claims must use zero confidence and no evidence references.",
          });
        }
        return;
      }
      if (claim.evidenceIds.length === 0) {
        context.addIssue({
          code: "custom",
          message:
            "Substantive claims require at least one evidence reference.",
        });
      }
    });

export const evidenceTextClaimSchema = evidenceClaimSchema(
  z.string().trim().min(1).max(4_000),
);

export const unknownTextClaim = () => ({
  confidence: 0,
  evidenceIds: [],
  value: null,
});

export const assertApprovedEvidenceReferences = (
  output: unknown,
  approvedEvidenceIds: readonly string[],
): void => {
  const approved = new Set(approvedEvidenceIds);
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (value === null || typeof value !== "object") return;
    for (const [key, nested] of Object.entries(value)) {
      if (key === "evidenceIds" && Array.isArray(nested)) {
        for (const evidenceId of nested) {
          if (typeof evidenceId !== "string" || !approved.has(evidenceId)) {
            throw new Error(
              "The agent output referenced evidence outside the approved execution context.",
            );
          }
        }
      } else {
        visit(nested);
      }
    }
  };
  visit(output);
};

export type CompanyEvidenceInput = z.output<typeof companyEvidenceInputSchema>;
export type OfferMatchingInput = z.output<typeof offerMatchingInputSchema>;
export type ContactPersonaInput = z.output<typeof contactPersonaInputSchema>;
export type OutreachStrategyInput = z.output<
  typeof outreachStrategyInputSchema
>;
