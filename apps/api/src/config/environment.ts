import { parseEnvironment } from "@outreach-iq/config";
import { z } from "zod";

const booleanEnvironmentSchema = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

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
    AI_EXECUTION_ENABLED: booleanEnvironmentSchema,
    AI_EXECUTION_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
    AI_EXECUTION_RATE_LIMIT_WINDOW_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(3_600),
    AI_MEMORY_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(60)
      .max(86_400)
      .default(3_600),
    AI_SAFETY_IDENTIFIER_SECRET: z
      .string()
      .min(32)
      .default("development-ai-safety-secret-change-me"),
    DELIVERY_ENABLED: booleanEnvironmentSchema,
    DELIVERY_CREDENTIAL_ACTIVE_KEY_VERSION: z.coerce
      .number()
      .int()
      .positive()
      .default(1),
    DELIVERY_CREDENTIAL_ENCRYPTION_KEYS: z
      .string()
      .trim()
      .min(1)
      .default("1:MDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDA="),
    DELIVERY_UNSUBSCRIBE_BASE_URL: z
      .url()
      .default("http://localhost:4000/api/v1"),
    DELIVERY_OUTBOX_BATCH_SIZE: z.coerce
      .number()
      .int()
      .min(1)
      .max(500)
      .default(50),
    DELIVERY_OUTBOX_MAX_ATTEMPTS: z.coerce
      .number()
      .int()
      .min(1)
      .max(20)
      .default(8),
    DELIVERY_OUTBOX_POLL_INTERVAL_MS: z.coerce
      .number()
      .int()
      .min(100)
      .max(60_000)
      .default(1_000),
    DELIVERY_QUEUE_PREFIX: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .default("outreach-iq:development"),
    DELIVERY_PROVIDER_SEND_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1_000)
      .max(120_000)
      .default(20_000),
    DELIVERY_AMBIGUOUS_RECOVERY_MS: z.coerce
      .number()
      .int()
      .min(10_000)
      .max(86_400_000)
      .default(300_000),
    DELIVERY_DOMAIN_RATE_LIMIT: z.coerce.number().int().positive().default(20),
    DELIVERY_DOMAIN_RATE_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(60_000),
    DELIVERY_PROVIDER_RATE_LIMIT: z.coerce
      .number()
      .int()
      .positive()
      .default(100),
    DELIVERY_PROVIDER_RATE_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(60_000),
    DELIVERY_WORKER_CONCURRENCY: z.coerce
      .number()
      .int()
      .min(1)
      .max(100)
      .default(5),
    DELIVERY_WEBHOOK_RATE_LIMIT_MAX: z.coerce
      .number()
      .int()
      .positive()
      .default(120),
    DELIVERY_WEBHOOK_RATE_LIMIT_WINDOW_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(60),
    DELIVERY_SUPPRESSION_HASH_SECRET: z
      .string()
      .min(32)
      .default("development-delivery-hash-secret-change-me"),
    GMAIL_OAUTH_CLIENT_ID: z.string().trim().min(1).optional(),
    GMAIL_OAUTH_CLIENT_SECRET: z.string().trim().min(1).optional(),
    GMAIL_OAUTH_REDIRECT_URI: z
      .url()
      .default(
        "http://localhost:4000/api/v1/sender-identities/gmail/oauth/callback",
      ),
    GMAIL_OAUTH_STATE_TTL_MS: z.coerce
      .number()
      .int()
      .min(60_000)
      .max(900_000)
      .default(600_000),
    GMAIL_PUBSUB_AUDIENCE: z.url().optional(),
    GMAIL_PUBSUB_SERVICE_ACCOUNT_EMAIL: z.email().optional(),
    GMAIL_PUBSUB_SUBSCRIPTION: z.string().trim().min(1).max(500).optional(),
    OPENAI_API_KEY: z.string().trim().min(1).optional(),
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
    REDIS_URL: z.url().default("redis://localhost:6379"),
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

    if (
      environment.NODE_ENV === "production" &&
      environment.AI_EXECUTION_ENABLED &&
      environment.OPENAI_API_KEY === undefined
    ) {
      context.addIssue({
        code: "custom",
        message:
          "OPENAI_API_KEY is required when AI execution is enabled in production.",
        path: ["OPENAI_API_KEY"],
      });
    }

    if (
      environment.NODE_ENV === "production" &&
      environment.AI_EXECUTION_ENABLED &&
      environment.AI_SAFETY_IDENTIFIER_SECRET ===
        "development-ai-safety-secret-change-me"
    ) {
      context.addIssue({
        code: "custom",
        message:
          "AI_SAFETY_IDENTIFIER_SECRET must be configured when AI execution is enabled in production.",
        path: ["AI_SAFETY_IDENTIFIER_SECRET"],
      });
    }

    if (
      environment.NODE_ENV === "production" &&
      environment.DELIVERY_ENABLED &&
      environment.DELIVERY_CREDENTIAL_ENCRYPTION_KEYS ===
        "1:MDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDA="
    ) {
      context.addIssue({
        code: "custom",
        message:
          "DELIVERY_CREDENTIAL_ENCRYPTION_KEYS must use production keys when delivery is enabled.",
        path: ["DELIVERY_CREDENTIAL_ENCRYPTION_KEYS"],
      });
    }

    if (
      environment.NODE_ENV === "production" &&
      environment.DELIVERY_ENABLED &&
      environment.DELIVERY_SUPPRESSION_HASH_SECRET ===
        "development-delivery-hash-secret-change-me"
    ) {
      context.addIssue({
        code: "custom",
        message:
          "DELIVERY_SUPPRESSION_HASH_SECRET must be configured when delivery is enabled.",
        path: ["DELIVERY_SUPPRESSION_HASH_SECRET"],
      });
    }

    if (
      environment.NODE_ENV === "production" &&
      environment.DELIVERY_ENABLED &&
      (environment.GMAIL_OAUTH_CLIENT_ID === undefined ||
        environment.GMAIL_OAUTH_CLIENT_SECRET === undefined)
    ) {
      context.addIssue({
        code: "custom",
        message:
          "GMAIL_OAUTH_CLIENT_ID and GMAIL_OAUTH_CLIENT_SECRET are required when delivery is enabled.",
        path: ["GMAIL_OAUTH_CLIENT_ID"],
      });
    }

    const gmailWebhookValues = [
      environment.GMAIL_PUBSUB_AUDIENCE,
      environment.GMAIL_PUBSUB_SERVICE_ACCOUNT_EMAIL,
      environment.GMAIL_PUBSUB_SUBSCRIPTION,
    ];
    const configuredGmailWebhookValues = gmailWebhookValues.filter(
      (value) => value !== undefined,
    ).length;
    if (
      configuredGmailWebhookValues !== 0 &&
      configuredGmailWebhookValues !== gmailWebhookValues.length
    ) {
      context.addIssue({
        code: "custom",
        message:
          "All Gmail Pub/Sub webhook settings must be configured together.",
        path: ["GMAIL_PUBSUB_AUDIENCE"],
      });
    }
  });

export type ServerEnvironment = z.output<typeof serverEnvironmentSchema>;

export const environment = parseEnvironment(
  serverEnvironmentSchema,
  process.env,
);
