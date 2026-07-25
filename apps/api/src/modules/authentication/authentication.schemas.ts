import { z } from "zod";

const normalizedEmailSchema = z
  .email()
  .max(320)
  .transform((value) => value.trim().toLowerCase());

const passwordSchema = z
  .string()
  .min(12, "Password must contain at least 12 characters.")
  .max(128, "Password must contain at most 128 characters.");

const personNameSchema = z.string().trim().min(1).max(255);
const tenantNameSchema = z.string().trim().min(1).max(255);

export const registrationSchema = z.object({
  email: normalizedEmailSchema,
  name: personNameSchema,
  organizationName: tenantNameSchema,
  password: passwordSchema,
  workspaceName: tenantNameSchema.default("Default Workspace"),
});

export const loginSchema = z.object({
  email: normalizedEmailSchema,
  password: passwordSchema,
  rememberMe: z.boolean().default(false),
});

export const forgotPasswordSchema = z.object({
  email: normalizedEmailSchema,
});

export const resetPasswordSchema = z.object({
  newPassword: passwordSchema,
  token: z.string().trim().min(1).max(2_048),
});

export const changePasswordSchema = z
  .object({
    currentPassword: passwordSchema,
    newPassword: passwordSchema,
    revokeOtherSessions: z.boolean().default(true),
  })
  .refine(
    ({ currentPassword, newPassword }) => currentPassword !== newPassword,
    {
      message: "The new password must be different from the current password.",
      path: ["newPassword"],
    },
  );

export const profileUpdateSchema = z
  .object({
    image: z
      .url()
      .max(2_048)
      .refine(
        (value) => ["http:", "https:"].includes(new URL(value).protocol),
        {
          message: "Profile image URLs must use HTTP or HTTPS.",
        },
      )
      .nullable()
      .optional(),
    name: personNameSchema.optional(),
  })
  .refine(({ image, name }) => image !== undefined || name !== undefined, {
    message: "At least one profile field must be supplied.",
  });

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(1).max(2_048),
});

export type RegistrationInput = z.output<typeof registrationSchema>;
export type LoginInput = z.output<typeof loginSchema>;
export type ForgotPasswordInput = z.output<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.output<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.output<typeof changePasswordSchema>;
export type ProfileUpdateInput = z.output<typeof profileUpdateSchema>;
export type VerifyEmailInput = z.output<typeof verifyEmailSchema>;
