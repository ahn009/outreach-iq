import { describe, expect, it } from "vitest";

import { GmailProvider } from "../src/modules/delivery/providers/gmail/gmail.provider.js";
import { ProviderError } from "../src/modules/delivery/providers/provider-errors.js";

const message = {
  bodyHtml: "<p>Hello Rae</p>",
  bodyText: "Hello Rae",
  deliveryId: "5f16b321-2918-4455-9a3b-7712016a50ab",
  recipientEmail: "rae@example.test",
  recipientName: "Rae",
  senderDisplayName: "Sender",
  senderEmail: "sender@example.test",
  stableMessageId: "<5f16b321-2918-4455-9a3b-7712016a50ab@example.test>",
  subject: "A quick question",
  unsubscribeUrl: "https://app.example.test/unsubscribe/token",
} as const;

describe("Gmail provider", () => {
  it("sends a base64url MIME message and returns safe identifiers", async () => {
    const requests: RequestInit[] = [];
    const provider = new GmailProvider({
      fetch: (_input, init) => {
        requests.push(init);
        return Promise.resolve(
          Response.json({ id: "gmail-message", threadId: "gmail-thread" }),
        );
      },
    });
    await expect(
      provider.send(message, { accessToken: "secret-access-token" }),
    ).resolves.toMatchObject({
      providerMessageId: "gmail-message",
      providerResponse: {
        id: "gmail-message",
        threadId: "gmail-thread",
      },
      providerThreadId: "gmail-thread",
    });
    const request = requests.at(0);
    expect(request).toBeDefined();
    const headers = new Headers(request?.headers);
    expect(headers.get("authorization")).toBe("Bearer secret-access-token");
    const requestBody = typeof request?.body === "string" ? request.body : "{}";
    const body = JSON.parse(requestBody) as { readonly raw: string };
    const mime = Buffer.from(body.raw, "base64url").toString("utf8");
    expect(mime).toContain(`Message-ID: ${message.stableMessageId}`);
    expect(mime).toContain(`X-OutreachIQ-Delivery-ID: ${message.deliveryId}`);
    expect(mime).toContain(`List-Unsubscribe: <${message.unsubscribeUrl}>`);
    expect(mime).not.toContain("secret-access-token");
  });

  it("classifies quota responses as retryable and network errors as ambiguous", async () => {
    const limited = new GmailProvider({
      fetch: () =>
        Promise.resolve(
          Response.json(
            {
              error: {
                errors: [{ reason: "rateLimitExceeded" }],
                message: "Rate limited",
              },
            },
            { headers: { "retry-after": "3" }, status: 429 },
          ),
        ),
    });
    await expect(
      limited.send(message, { accessToken: "token" }),
    ).rejects.toMatchObject({
      ambiguous: false,
      code: "GMAIL_RATE_LIMITED",
      retryAfterMs: 3_000,
      retryable: true,
    });

    const ambiguous = new GmailProvider({
      fetch: () => Promise.reject(new TypeError("network failed")),
    });
    try {
      await ambiguous.send(message, { accessToken: "token" });
      throw new Error("Expected Gmail send to fail.");
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(ProviderError);
      expect(error).toMatchObject({
        ambiguous: true,
        code: "GMAIL_NETWORK_AMBIGUOUS",
        retryable: false,
      });
    }
  });

  it("maps authentication, provider, policy, and malformed responses safely", async () => {
    const providerFor = (response: Response) =>
      new GmailProvider({
        fetch: () => Promise.resolve(response),
      });
    await expect(
      providerFor(
        Response.json(
          { error: { message: "token detail must not leak" } },
          { status: 401 },
        ),
      ).send(message, { accessToken: "token" }),
    ).rejects.toMatchObject({
      code: "GMAIL_AUTHENTICATION_FAILED",
      kind: "authentication",
      retryable: false,
    });
    await expect(
      providerFor(
        Response.json(
          { error: { message: "internal provider detail" } },
          { status: 503 },
        ),
      ).send(message, { accessToken: "token" }),
    ).rejects.toMatchObject({
      code: "GMAIL_PROVIDER_UNAVAILABLE",
      kind: "provider",
      retryable: true,
    });
    await expect(
      providerFor(
        Response.json(
          { error: { message: "recipient-specific private detail" } },
          { status: 400 },
        ),
      ).send(message, { accessToken: "token" }),
    ).rejects.toMatchObject({
      code: "GMAIL_HTTP_400",
      message: "Gmail rejected the request with HTTP 400.",
      retryable: false,
    });
    await expect(
      providerFor(Response.json({ unexpected: true })).send(message, {
        accessToken: "token",
      }),
    ).rejects.toMatchObject({
      ambiguous: true,
      code: "GMAIL_RESPONSE_INVALID",
      retryable: false,
    });
  });
});
