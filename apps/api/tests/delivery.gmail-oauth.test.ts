import {
  deliveryOAuthStateSchema,
  senderIdentitySchema,
  type AiTenantScope,
  type CreateDeliveryOAuthStateInput,
  type CreateSenderIdentityInput,
  type DeliveryOAuthState,
  type DeliveryOAuthStateRepository,
  type SenderIdentity,
  type SenderIdentityCredentialInput,
  type SenderIdentityRepository,
  type UpdateSenderIdentityInput,
} from "@outreach-iq/database";
import { describe, expect, it } from "vitest";

import { CredentialVault } from "../src/modules/delivery/credential-vault.js";
import { GmailOAuthService } from "../src/modules/delivery/providers/gmail/gmail-oauth.service.js";
import type { GmailHttpClient } from "../src/modules/delivery/providers/gmail/gmail.provider.js";

class InMemoryOAuthStateRepository implements DeliveryOAuthStateRepository {
  public state: DeliveryOAuthState | null = null;

  public create(
    input: CreateDeliveryOAuthStateInput,
  ): Promise<DeliveryOAuthState> {
    this.state = deliveryOAuthStateSchema.parse({
      ...input,
      codeVerifierAuthTag: input.codeVerifier.authTag,
      codeVerifierIv: input.codeVerifier.iv,
      consumedAt: null,
      createdAt: new Date("2026-07-31T00:00:00.000Z"),
      credentialKeyVersion: input.codeVerifier.keyVersion,
      encryptedCodeVerifier: input.codeVerifier.ciphertext,
      id: crypto.randomUUID(),
    });
    return Promise.resolve(this.state);
  }

  public consume(
    stateHash: string,
    now: Date,
  ): Promise<DeliveryOAuthState | null> {
    if (
      this.state === null ||
      this.state.stateHash !== stateHash ||
      this.state.consumedAt !== null ||
      this.state.expiresAt <= now
    ) {
      return Promise.resolve(null);
    }
    this.state = deliveryOAuthStateSchema.parse({
      ...this.state,
      consumedAt: now,
    });
    return Promise.resolve(this.state);
  }
}

class InMemorySenderRepository implements SenderIdentityRepository {
  public sender: SenderIdentity;

  public constructor(sender: SenderIdentity) {
    this.sender = sender;
  }

  public create(_input: CreateSenderIdentityInput): Promise<SenderIdentity> {
    return Promise.resolve(this.sender);
  }

  public findById(
    scope: AiTenantScope,
    id: string,
  ): Promise<SenderIdentity | null> {
    return Promise.resolve(
      this.sender.id === id &&
        this.sender.organizationId === scope.organizationId &&
        this.sender.workspaceId === scope.workspaceId
        ? this.sender
        : null,
    );
  }

  public findActiveByProviderEmail(): Promise<SenderIdentity | null> {
    return Promise.resolve(
      this.sender.status === "active" ? this.sender : null,
    );
  }

  public list(): Promise<readonly SenderIdentity[]> {
    return Promise.resolve([this.sender]);
  }

  public setCredentials(
    _scope: AiTenantScope,
    _id: string,
    _expectedVersion: number,
    input: SenderIdentityCredentialInput,
  ): Promise<SenderIdentity> {
    this.sender = senderIdentitySchema.parse({
      ...this.sender,
      credentialKeyVersion: input.refreshToken.keyVersion,
      encryptedRefreshToken: input.refreshToken.ciphertext,
      oauthScopes: input.oauthScopes,
      oauthSubject: input.oauthSubject,
      refreshTokenAuthTag: input.refreshToken.authTag,
      refreshTokenIv: input.refreshToken.iv,
      status: input.status,
      updatedAt: new Date(),
      version: this.sender.version + 1,
    });
    return Promise.resolve(this.sender);
  }

  public softDelete(): Promise<SenderIdentity> {
    return Promise.resolve(this.sender);
  }

  public update(
    _scope: AiTenantScope,
    _id: string,
    _expectedVersion: number,
    _input: UpdateSenderIdentityInput,
  ): Promise<SenderIdentity> {
    return Promise.resolve(this.sender);
  }
}

describe("Gmail OAuth service", () => {
  it("binds PKCE state to the user and stores only encrypted refresh tokens", async () => {
    const scope = {
      organizationId: crypto.randomUUID(),
      workspaceId: crypto.randomUUID(),
    };
    const userId = crypto.randomUUID();
    const sender = senderIdentitySchema.parse({
      ...scope,
      createdAt: new Date(),
      createdByUserId: userId,
      credentialKeyVersion: null,
      dailyQuota: 100,
      deletedAt: null,
      displayName: "Sender",
      email: "sender@example.test",
      encryptedRefreshToken: null,
      hourlyQuota: 20,
      id: crypto.randomUUID(),
      normalizedEmail: "sender@example.test",
      oauthScopes: [],
      oauthSubject: null,
      provider: "gmail",
      refreshTokenAuthTag: null,
      refreshTokenIv: null,
      signature: null,
      status: "inactive",
      timezone: "UTC",
      updatedAt: new Date(),
      version: 1,
    });
    const oauthStates = new InMemoryOAuthStateRepository();
    const senders = new InMemorySenderRepository(sender);
    const requests: Array<{ readonly body: string; readonly url: string }> = [];
    const responses = [
      Response.json({
        access_token: "access-token",
        expires_in: 3_600,
        refresh_token: "plain-refresh-token",
        scope: "openid email https://www.googleapis.com/auth/gmail.send",
        token_type: "Bearer",
      }),
      Response.json({
        email: "sender@example.test",
        email_verified: true,
        sub: "google-subject",
      }),
      Response.json({
        access_token: "refreshed-access-token",
        expires_in: 3_600,
        token_type: "Bearer",
      }),
    ];
    const http: GmailHttpClient = {
      fetch: (input, init) => {
        requests.push({
          body:
            init.body instanceof URLSearchParams
              ? init.body.toString()
              : typeof init.body === "string"
                ? init.body
                : "",
          url: String(input),
        });
        const response = responses.shift();
        if (response === undefined) {
          return Promise.reject(new Error("Unexpected HTTP request."));
        }
        return Promise.resolve(response);
      },
    };
    const service = new GmailOAuthService(
      oauthStates,
      senders,
      new CredentialVault({
        activeKeyVersion: 1,
        encodedKeys: `1:${Buffer.alloc(32, 9).toString("base64")}`,
      }),
      {
        authorizationEndpoint: "https://accounts.example.test/auth",
        clientId: "client-id",
        clientSecret: "client-secret",
        redirectUri: "https://api.example.test/oauth/callback",
        stateTtlMs: 600_000,
        tokenEndpoint: "https://accounts.example.test/token",
        userInfoEndpoint: "https://accounts.example.test/userinfo",
      },
      http,
      () => new Date("2026-07-31T00:00:00.000Z"),
    );

    const authorization = await service.createAuthorizationUrl(
      scope,
      userId,
      sender.id,
      "/sender-identities",
    );
    const authorizationUrl = new URL(authorization.authorizationUrl);
    expect(authorizationUrl.searchParams.get("code_challenge_method")).toBe(
      "S256",
    );
    expect(authorizationUrl.searchParams.get("access_type")).toBe("offline");
    const state = authorizationUrl.searchParams.get("state");
    expect(state).not.toBeNull();
    const completed = await service.completeAuthorization(
      { code: "authorization-code", state },
      userId,
    );
    expect(completed).toMatchObject({
      returnPath: "/sender-identities",
      senderIdentity: {
        oauthSubject: "google-subject",
        status: "active",
      },
    });
    expect(completed.senderIdentity.encryptedRefreshToken).not.toContain(
      "plain-refresh-token",
    );
    expect(requests.at(0)?.body).toContain("code_verifier=");
    expect(await service.getAccessToken(completed.senderIdentity)).toBe(
      "access-token",
    );
    service.invalidateAccessToken(sender.id);
    expect(await service.getAccessToken(completed.senderIdentity)).toBe(
      "refreshed-access-token",
    );
    expect(requests.at(2)?.body).toContain("refresh_token=plain-refresh-token");
    await expect(
      service.completeAuthorization(
        { code: "authorization-code", state },
        userId,
      ),
    ).rejects.toThrow(/invalid or expired/i);
  });

  it("rejects token responses that do not explicitly grant Gmail send", async () => {
    const scope = {
      organizationId: crypto.randomUUID(),
      workspaceId: crypto.randomUUID(),
    };
    const userId = crypto.randomUUID();
    const sender = senderIdentitySchema.parse({
      ...scope,
      createdAt: new Date(),
      createdByUserId: userId,
      credentialKeyVersion: null,
      dailyQuota: 100,
      deletedAt: null,
      displayName: "Sender",
      email: "sender@example.test",
      encryptedRefreshToken: null,
      hourlyQuota: 20,
      id: crypto.randomUUID(),
      normalizedEmail: "sender@example.test",
      oauthScopes: [],
      oauthSubject: null,
      provider: "gmail",
      refreshTokenAuthTag: null,
      refreshTokenIv: null,
      signature: null,
      status: "inactive",
      timezone: "UTC",
      updatedAt: new Date(),
      version: 1,
    });
    const states = new InMemoryOAuthStateRepository();
    const service = new GmailOAuthService(
      states,
      new InMemorySenderRepository(sender),
      new CredentialVault({
        activeKeyVersion: 1,
        encodedKeys: `1:${Buffer.alloc(32, 9).toString("base64")}`,
      }),
      {
        clientId: "client-id",
        clientSecret: "client-secret",
        redirectUri: "https://api.example.test/oauth/callback",
        stateTtlMs: 600_000,
      },
      {
        fetch: () =>
          Promise.resolve(
            Response.json({
              access_token: "access-token",
              expires_in: 3_600,
              refresh_token: "refresh-token",
              token_type: "Bearer",
            }),
          ),
      },
      () => new Date("2026-07-31T00:00:00.000Z"),
    );
    const authorization = await service.createAuthorizationUrl(
      scope,
      userId,
      sender.id,
      "/sender-identities",
    );
    const state = new URL(authorization.authorizationUrl).searchParams.get(
      "state",
    );
    await expect(
      service.completeAuthorization(
        { code: "authorization-code", state },
        userId,
      ),
    ).rejects.toMatchObject({ code: "GMAIL_OAUTH_SCOPE_INSUFFICIENT" });
  });
});
