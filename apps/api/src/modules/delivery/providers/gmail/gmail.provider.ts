import { z } from "zod";

import type {
  EmailProviderAdapter,
  ProviderCredential,
  ProviderMessage,
  ProviderSendResult,
} from "../email-provider.js";
import { ProviderError } from "../provider-errors.js";
import { buildGmailMimeMessage } from "./gmail-mime.js";

const GMAIL_SEND_URL =
  "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

const gmailResponseSchema = z
  .object({
    id: z.string().trim().min(1).max(255),
    threadId: z.string().trim().min(1).max(255).optional(),
  })
  .loose();

const googleErrorSchema = z
  .object({
    error: z
      .object({
        errors: z
          .array(
            z
              .object({
                reason: z.string().trim().min(1).max(100),
              })
              .loose(),
          )
          .optional(),
        message: z.string().trim().min(1).max(500).optional(),
      })
      .loose(),
  })
  .loose();

export interface GmailHttpClient {
  fetch(input: string | URL, init: RequestInit): Promise<Response>;
}

const defaultHttpClient: GmailHttpClient = {
  fetch: (input, init) => fetch(input, init),
};

const retryAfterMs = (response: Response): number | undefined => {
  const value = response.headers.get("retry-after");
  if (value === null) {
    return undefined;
  }
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1_000;
  }
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
};

const safeGoogleErrorReason = async (
  response: Response,
): Promise<string | null> => {
  try {
    const parsed = googleErrorSchema.safeParse(await response.json());
    if (!parsed.success) {
      return null;
    }
    return parsed.data.error.errors?.at(0)?.reason ?? null;
  } catch {
    return null;
  }
};

const toProviderError = async (response: Response): Promise<ProviderError> => {
  const reason = await safeGoogleErrorReason(response);
  const rateLimitedReasons = new Set([
    "dailyLimitExceeded",
    "quotaExceeded",
    "rateLimitExceeded",
    "userRateLimitExceeded",
  ]);
  if (response.status === 401) {
    return new ProviderError("Gmail authorization is no longer valid.", {
      ambiguous: false,
      code: "GMAIL_AUTHENTICATION_FAILED",
      kind: "authentication",
      retryable: false,
    });
  }
  if (
    response.status === 429 ||
    (response.status === 403 &&
      reason !== null &&
      rateLimitedReasons.has(reason))
  ) {
    const retryAfter = retryAfterMs(response);
    return new ProviderError("Gmail rate or quota limit was reached.", {
      ambiguous: false,
      code: "GMAIL_RATE_LIMITED",
      kind: response.status === 429 ? "rate_limit" : "quota",
      ...(retryAfter === undefined ? {} : { retryAfterMs: retryAfter }),
      retryable: true,
    });
  }
  if (response.status >= 500) {
    const retryAfter = retryAfterMs(response);
    return new ProviderError("Gmail is temporarily unavailable.", {
      ambiguous: false,
      code: "GMAIL_PROVIDER_UNAVAILABLE",
      kind: "provider",
      ...(retryAfter === undefined ? {} : { retryAfterMs: retryAfter }),
      retryable: true,
    });
  }
  return new ProviderError(
    `Gmail rejected the request with HTTP ${response.status}.`,
    {
      ambiguous: false,
      code: `GMAIL_HTTP_${response.status}`,
      kind: response.status === 403 ? "policy" : "provider",
      retryable: false,
    },
  );
};

export class GmailProvider implements EmailProviderAdapter {
  public readonly provider = "gmail" as const;
  public readonly capabilities = {
    deliveryEvents: false,
    messageThreads: true,
    openEvents: false,
    providerScheduling: false,
    signedWebhooks: false,
  } as const;

  public constructor(
    private readonly http: GmailHttpClient = defaultHttpClient,
    private readonly timeoutMs = 20_000,
  ) {}

  public async send(
    message: ProviderMessage,
    credential: ProviderCredential,
    signal?: AbortSignal,
  ): Promise<ProviderSendResult> {
    const startedAt = performance.now();
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const combinedSignal =
      signal === undefined ? timeout : AbortSignal.any([signal, timeout]);
    let response: Response;
    try {
      response = await this.http.fetch(GMAIL_SEND_URL, {
        body: JSON.stringify({
          raw: Buffer.from(buildGmailMimeMessage(message), "utf8").toString(
            "base64url",
          ),
        }),
        headers: {
          accept: "application/json",
          authorization: `Bearer ${credential.accessToken}`,
          "content-type": "application/json",
        },
        method: "POST",
        signal: combinedSignal,
      });
    } catch {
      throw new ProviderError(
        "The Gmail send result is ambiguous after a network failure.",
        {
          ambiguous: true,
          code: "GMAIL_NETWORK_AMBIGUOUS",
          kind: "network",
          retryable: false,
        },
      );
    }
    if (!response.ok) {
      throw await toProviderError(response);
    }
    const parsed = gmailResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      throw new ProviderError("Gmail returned an invalid send response.", {
        ambiguous: true,
        code: "GMAIL_RESPONSE_INVALID",
        kind: "provider",
        retryable: false,
      });
    }
    return {
      latencyMs: Math.max(0, Math.round(performance.now() - startedAt)),
      providerMessageId: parsed.data.id,
      providerResponse: {
        id: parsed.data.id,
        ...(parsed.data.threadId === undefined
          ? {}
          : { threadId: parsed.data.threadId }),
      },
      providerThreadId: parsed.data.threadId ?? null,
    };
  }
}
