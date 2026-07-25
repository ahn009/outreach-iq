import { z } from "zod";

import { mutableEntityFields } from "./common.js";

const persistedEmailSchema = z
  .email()
  .max(320)
  .refine((email) => email === email.trim().toLowerCase(), {
    message: "Email must be normalized.",
  });

const normalizedEmailInputSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(320));

export const userSchema = z.object({
  ...mutableEntityFields,
  email: persistedEmailSchema,
  emailVerified: z.boolean(),
  image: z.url().nullable(),
  name: z.string().trim().min(1).max(255),
});

export const createUserSchema = userSchema
  .pick({
    email: true,
    emailVerified: true,
    image: true,
    name: true,
  })
  .extend({
    email: normalizedEmailInputSchema,
    emailVerified: z.boolean().default(false),
    image: z.url().nullable().default(null),
  });

export type User = z.output<typeof userSchema>;
export type CreateUserInput = z.input<typeof createUserSchema>;
