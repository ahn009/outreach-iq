import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { z } from "zod";

import { ApplicationError } from "../../../../shared/errors/application-error.js";
import type {
  ProviderWebhookAdapter,
  StandardProviderEvent,
} from "../provider-webhook.js";

const envelopeSchema = z
  .object({
    message: z
      .object({
        data: z.string().trim().min(1).max(10_000),
        messageId: z.string().trim().min(1).max(255),
        publishTime: z.iso.datetime(),
      })
      .strict(),
    subscription: z.string().trim().min(1).max(500),
  })
  .strict();

const notificationSchema = z
  .object({
    emailAddress: z.email(),
    historyId: z.string().regex(/^\d+$/u).max(255),
  })
  .strict();

export interface GmailWebhookInput {
  readonly authorizationHeader: string | undefined;
  readonly body: unknown;
}

export interface GmailWebhookOptions {
  readonly audience: string;
  readonly serviceAccountEmail: string;
  readonly subscription: string;
}

export interface GoogleOidcVerifier {
  verify(token: string, audience: string): Promise<JWTPayload>;
}

class JoseGoogleOidcVerifier implements GoogleOidcVerifier {
  private readonly jwks = createRemoteJWKSet(
    new URL("https://www.googleapis.com/oauth2/v3/certs"),
  );

  public async verify(token: string, audience: string): Promise<JWTPayload> {
    const result = await jwtVerify(token, this.jwks, {
      audience,
      issuer: ["accounts.google.com", "https://accounts.google.com"],
    });
    return result.payload;
  }
}

const bearerToken = (header: string | undefined): string => {
  const match = /^Bearer ([A-Za-z0-9._~-]+)$/u.exec(header ?? "");
  if (match?.[1] === undefined) {
    throw new ApplicationError(
      "GMAIL_WEBHOOK_UNAUTHORIZED",
      "The webhook authorization token is missing or invalid.",
      401,
    );
  }
  return match[1];
};

const decodeNotification = (data: string): unknown => {
  try {
    return JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
  } catch {
    throw new ApplicationError(
      "GMAIL_WEBHOOK_PAYLOAD_INVALID",
      "The Gmail notification payload is invalid.",
      400,
    );
  }
};

export class GmailWebhookAdapter implements ProviderWebhookAdapter<GmailWebhookInput> {
  public constructor(
    private readonly options: GmailWebhookOptions,
    private readonly verifier: GoogleOidcVerifier = new JoseGoogleOidcVerifier(),
  ) {}

  public async verifyAndNormalize(
    input: GmailWebhookInput,
  ): Promise<StandardProviderEvent> {
    let claims: JWTPayload;
    try {
      claims = await this.verifier.verify(
        bearerToken(input.authorizationHeader),
        this.options.audience,
      );
    } catch (error: unknown) {
      if (error instanceof ApplicationError) {
        throw error;
      }
      throw new ApplicationError(
        "GMAIL_WEBHOOK_UNAUTHORIZED",
        "The webhook authorization token could not be verified.",
        401,
      );
    }
    if (
      claims.email !== this.options.serviceAccountEmail ||
      (claims.email_verified !== true && claims.email_verified !== "true")
    ) {
      throw new ApplicationError(
        "GMAIL_WEBHOOK_IDENTITY_INVALID",
        "The webhook service identity is not authorized.",
        403,
      );
    }
    const envelope = envelopeSchema.parse(input.body);
    if (envelope.subscription !== this.options.subscription) {
      throw new ApplicationError(
        "GMAIL_WEBHOOK_SUBSCRIPTION_INVALID",
        "The webhook subscription is not authorized.",
        403,
      );
    }
    const notification = notificationSchema.parse(
      decodeNotification(envelope.message.data),
    );
    return {
      eventId: envelope.message.messageId,
      eventType: "mailbox_history",
      occurredAt: new Date(envelope.message.publishTime),
      provider: "gmail",
      providerMessageId: null,
      safePayload: {
        emailAddress: notification.emailAddress.toLowerCase(),
        historyId: notification.historyId,
        publishTime: envelope.message.publishTime,
        subscription: envelope.subscription,
      },
    };
  }
}
