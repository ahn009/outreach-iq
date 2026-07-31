import { describe, expect, it } from "vitest";

import {
  GmailWebhookAdapter,
  type GoogleOidcVerifier,
} from "../src/modules/delivery/providers/gmail/gmail-webhook.adapter.js";

const options = {
  audience: "https://api.example.test/api/v1/webhooks/gmail",
  serviceAccountEmail: "gmail-push@example-project.iam.gserviceaccount.com",
  subscription: "projects/example-project/subscriptions/outreach-iq-gmail",
} as const;

const body = {
  message: {
    data: Buffer.from(
      JSON.stringify({
        emailAddress: "Sender@Example.test",
        historyId: "9876543210",
      }),
      "utf8",
    ).toString("base64url"),
    messageId: "2070443601311540",
    publishTime: "2026-07-31T00:00:00.000Z",
  },
  subscription: options.subscription,
};

describe("Gmail Pub/Sub webhook adapter", () => {
  it("verifies OIDC identity and normalizes only safe mailbox metadata", async () => {
    const verifier: GoogleOidcVerifier = {
      verify: (_token, audience) => {
        expect(audience).toBe(options.audience);
        return Promise.resolve({
          aud: audience,
          email: options.serviceAccountEmail,
          email_verified: true,
          iss: "https://accounts.google.com",
          sub: "service-account-subject",
        });
      },
    };
    const adapter = new GmailWebhookAdapter(options, verifier);
    await expect(
      adapter.verifyAndNormalize({
        authorizationHeader: "Bearer signed.jwt.token",
        body,
      }),
    ).resolves.toEqual({
      eventId: "2070443601311540",
      eventType: "mailbox_history",
      occurredAt: new Date("2026-07-31T00:00:00.000Z"),
      provider: "gmail",
      providerMessageId: null,
      safePayload: {
        emailAddress: "sender@example.test",
        historyId: "9876543210",
        publishTime: "2026-07-31T00:00:00.000Z",
        subscription: options.subscription,
      },
    });
  });

  it("rejects an unexpected Pub/Sub service identity or subscription", async () => {
    const verifier: GoogleOidcVerifier = {
      verify: () =>
        Promise.resolve({
          email: "attacker@example.test",
          email_verified: true,
        }),
    };
    const adapter = new GmailWebhookAdapter(options, verifier);
    await expect(
      adapter.verifyAndNormalize({
        authorizationHeader: "Bearer signed.jwt.token",
        body,
      }),
    ).rejects.toMatchObject({ code: "GMAIL_WEBHOOK_IDENTITY_INVALID" });

    const validVerifier: GoogleOidcVerifier = {
      verify: () =>
        Promise.resolve({
          email: options.serviceAccountEmail,
          email_verified: true,
        }),
    };
    await expect(
      new GmailWebhookAdapter(options, validVerifier).verifyAndNormalize({
        authorizationHeader: "Bearer signed.jwt.token",
        body: { ...body, subscription: "projects/other/subscriptions/other" },
      }),
    ).rejects.toMatchObject({
      code: "GMAIL_WEBHOOK_SUBSCRIPTION_INVALID",
    });
  });
});
