import { parseEnvironment } from "@outreach-iq/config";
import { z } from "zod";

const serverEnvironmentSchema = z
  .object({
    API_HOST: z.string().min(1).default("0.0.0.0"),
    API_PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
    CORS_ORIGINS: z
      .string()
      .default("http://localhost:3000")
      .transform((value) =>
        value
          .split(",")
          .map((origin) => origin.trim())
          .filter((origin) => origin.length > 0),
      )
      .pipe(z.array(z.url()).min(1)),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    GOOGLE_SHEETS_ACCESS_TOKEN: z.string().trim().min(1).optional(),
    LEAD_IMPORT_MAX_FILE_BYTES: z.coerce
      .number()
      .int()
      .min(1_024)
      .max(50 * 1_024 * 1_024)
      .default(10 * 1_024 * 1_024),
    PLAYWRIGHT_EXECUTABLE_PATH: z.string().trim().min(1).optional(),
    RESEARCH_BROWSER_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1_000)
      .max(60_000)
      .default(15_000),
    RESEARCH_HTTP_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1_000)
      .max(30_000)
      .default(10_000),
    RESEARCH_MAX_REDIRECTS: z.coerce.number().int().min(0).max(10).default(5),
    RESEARCH_MAX_RESPONSE_BYTES: z.coerce
      .number()
      .int()
      .min(1_024)
      .max(10 * 1_024 * 1_024)
      .default(5 * 1_024 * 1_024),
    RESEARCH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
    RESEARCH_RATE_LIMIT_WINDOW_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(3_600),
    RESEARCH_STORAGE_DIRECTORY: z
      .string()
      .trim()
      .min(1)
      .default("storage/research"),
    RESEARCH_USER_AGENT: z
      .string()
      .trim()
      .min(8)
      .max(255)
      .default("OutreachIQResearch/1.0 (+http://localhost:3000)"),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
    ARGON2_MEMORY_COST_KIB: z.coerce.number().int().min(19_456).default(65_536),
    ARGON2_PARALLELISM: z.coerce.number().int().min(1).max(16).default(1),
    ARGON2_TIME_COST: z.coerce.number().int().min(2).max(10).default(3),
    AUTH_NOTIFICATION_DIRECTORY: z
      .string()
      .trim()
      .min(1)
      .default("storage/auth-notifications"),
    AUTH_NOTIFICATION_MODE: z.enum(["file", "disabled"]).default("file"),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
    AUTH_RATE_LIMIT_WINDOW_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(60),
    AUTH_SESSION_EXPIRES_IN_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(2_592_000),
    AUTH_SESSION_UPDATE_AGE_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(86_400),
    AUTH_WEB_URL: z.url().default("http://localhost:3000"),
    BETTER_AUTH_SECRET: z
      .string()
      .min(32)
      .default("development-only-secret-change-before-production"),
    BETTER_AUTH_URL: z.url().default("http://localhost:4000"),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
  })
  .superRefine((environment, context) => {
    if (
      environment.NODE_ENV === "production" &&
      environment.BETTER_AUTH_SECRET ===
        "development-only-secret-change-before-production"
    ) {
      context.addIssue({
        code: "custom",
        message: "BETTER_AUTH_SECRET must be configured in production.",
        path: ["BETTER_AUTH_SECRET"],
      });
    }

    if (
      environment.NODE_ENV === "production" &&
      environment.AUTH_NOTIFICATION_MODE === "file"
    ) {
      context.addIssue({
        code: "custom",
        message:
          "File authentication notifications cannot be used in production.",
        path: ["AUTH_NOTIFICATION_MODE"],
      });
    }
  });

export type ServerEnvironment = z.output<typeof serverEnvironmentSchema>;

export const environment = parseEnvironment(
  serverEnvironmentSchema,
  process.env,
);
