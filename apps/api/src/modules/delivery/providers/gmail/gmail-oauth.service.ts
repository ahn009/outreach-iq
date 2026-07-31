import { createHash, randomBytes } from "node:crypto";

import type {
  AiTenantScope,
  DeliveryOAuthStateRepository,
  SenderIdentity,
  SenderIdentityRepository,
} from "@outreach-iq/database";
import { z } from "zod";

import { ApplicationError } from "../../../../shared/errors/application-error.js";
import type { CredentialVault } from "../../credential-vault.js";
import type { GmailHttpClient } from "./gmail.provider.js";

const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
const REQUIRED_SCOPES = ["openid", "email", GMAIL_SEND_SCOPE] as const;

const tokenResponseSchema = z
  .object({
    access_token: z.string().trim().min(1),
    expires_in: z.number().int().positive(),
    refresh_token: z.string().trim().min(1).optional(),
    scope: z.string().trim().min(1).optional(),
    token_type: z.string().trim().min(1),
  })
  .loose();

const userInfoSchema = z
  .object({
    email: z.email(),
    email_verified: z.boolean(),
    sub: z.string().trim().min(1).max(255),
  })
  .loose();

const oauthCallbackSchema = z
  .object({
    code: z.string().trim().min(1).max(4_096),
    state: z.string().trim().min(32).max(512),
  })
  .strict();

export interface GmailOAuthOptions {
  readonly authorizationEndpoint?: string;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly redirectUri: string;
  readonly stateTtlMs: number;
  readonly tokenEndpoint?: string;
  readonly userInfoEndpoint?: string;
}

export interface GmailAuthorizationResult {
  readonly authorizationUrl: string;
}

export interface GmailOAuthCompletion {
  readonly returnPath: string;
  readonly senderIdentity: SenderIdentity;
}

interface CachedAccessToken {
  readonly expiresAt: number;
  readonly token: string;
}

const defaultHttpClient: GmailHttpClient = {
  fetch: (input, init) => fetch(input, init),
};

const hash = (value: string): string =>
  createHash("sha256").update(value, "utf8").digest("hex");

const verifierContext = (stateHash: string): string =>
  `gmail-oauth-state:${stateHash}`;

const refreshTokenContext = (
  scope: AiTenantScope,
  senderIdentityId: string,
): string =>
  `gmail-refresh:${scope.organizationId}:${scope.workspaceId}:${senderIdentityId}`;

const parseTokenResponse = async (response: Response) => {
  if (!response.ok) {
    throw new ApplicationError(
      "GMAIL_OAUTH_TOKEN_EXCHANGE_FAILED",
      "Google did not accept the OAuth token request.",
      422,
    );
  }
  const parsed = tokenResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new ApplicationError(
      "GMAIL_OAUTH_TOKEN_RESPONSE_INVALID",
      "Google returned an invalid OAuth token response.",
      502,
    );
  }
  return parsed.data;
};

export class GmailOAuthService {
  private readonly accessTokens = new Map<string, CachedAccessToken>();
  private readonly refreshes = new Map<string, Promise<CachedAccessToken>>();
  private readonly authorizationEndpoint: string;
  private readonly tokenEndpoint: string;
  private readonly userInfoEndpoint: string;

  public constructor(
    private readonly oauthStates: DeliveryOAuthStateRepository,
    private readonly senderIdentities: SenderIdentityRepository,
    private readonly vault: CredentialVault,
    private readonly options: GmailOAuthOptions,
    private readonly http: GmailHttpClient = defaultHttpClient,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.authorizationEndpoint =
      options.authorizationEndpoint ??
      "https://accounts.google.com/o/oauth2/v2/auth";
    this.tokenEndpoint =
      options.tokenEndpoint ?? "https://oauth2.googleapis.com/token";
    this.userInfoEndpoint =
      options.userInfoEndpoint ??
      "https://openidconnect.googleapis.com/v1/userinfo";
    if (options.stateTtlMs < 60_000 || options.stateTtlMs > 15 * 60_000) {
      throw new Error(
        "Gmail OAuth state TTL must be between 1 and 15 minutes.",
      );
    }
  }

  public async createAuthorizationUrl(
    scope: AiTenantScope,
    userId: string,
    senderIdentityId: string,
    returnPath: string,
  ): Promise<GmailAuthorizationResult> {
    const sender = await this.senderIdentities.findById(
      scope,
      senderIdentityId,
    );
    if (sender === null || sender.provider !== "gmail") {
      throw new ApplicationError(
        "GMAIL_SENDER_NOT_FOUND",
        "The Gmail sender identity was not found.",
        404,
      );
    }
    if (!returnPath.startsWith("/") || returnPath.startsWith("//")) {
      throw new ApplicationError(
        "GMAIL_OAUTH_RETURN_PATH_INVALID",
        "The OAuth return path must be application-relative.",
        422,
      );
    }
    const state = randomBytes(32).toString("base64url");
    const stateHash = hash(state);
    const verifier = randomBytes(64).toString("base64url");
    const challenge = createHash("sha256")
      .update(verifier, "utf8")
      .digest("base64url");
    await this.oauthStates.create({
      ...scope,
      codeVerifier: this.vault.encrypt(verifier, verifierContext(stateHash)),
      expiresAt: new Date(this.now().getTime() + this.options.stateTtlMs),
      redirectUri: this.options.redirectUri,
      returnPath,
      senderIdentityId,
      stateHash,
      userId,
    });
    const authorizationUrl = new URL(this.authorizationEndpoint);
    authorizationUrl.search = new URLSearchParams({
      access_type: "offline",
      client_id: this.options.clientId,
      code_challenge: challenge,
      code_challenge_method: "S256",
      include_granted_scopes: "true",
      prompt: "consent",
      redirect_uri: this.options.redirectUri,
      response_type: "code",
      scope: REQUIRED_SCOPES.join(" "),
      state,
    }).toString();
    return { authorizationUrl: authorizationUrl.toString() };
  }

  public async completeAuthorization(
    callback: unknown,
    currentUserId: string,
  ): Promise<GmailOAuthCompletion> {
    const input = oauthCallbackSchema.parse(callback);
    const stateHash = hash(input.state);
    const state = await this.oauthStates.consume(stateHash, this.now());
    if (state === null || state.userId !== currentUserId) {
      throw new ApplicationError(
        "GMAIL_OAUTH_STATE_INVALID",
        "The Gmail authorization state is invalid or expired.",
        422,
      );
    }
    const scope = {
      organizationId: state.organizationId,
      workspaceId: state.workspaceId,
    };
    const sender = await this.senderIdentities.findById(
      scope,
      state.senderIdentityId,
    );
    if (sender === null || sender.provider !== "gmail") {
      throw new ApplicationError(
        "GMAIL_SENDER_NOT_FOUND",
        "The Gmail sender identity was not found.",
        404,
      );
    }
    const verifier = this.vault.decrypt(
      {
        authTag: state.codeVerifierAuthTag,
        ciphertext: state.encryptedCodeVerifier,
        iv: state.codeVerifierIv,
        keyVersion: state.credentialKeyVersion,
      },
      verifierContext(state.stateHash),
    );
    const token = await parseTokenResponse(
      await this.http.fetch(this.tokenEndpoint, {
        body: new URLSearchParams({
          client_id: this.options.clientId,
          client_secret: this.options.clientSecret,
          code: input.code,
          code_verifier: verifier,
          grant_type: "authorization_code",
          redirect_uri: state.redirectUri,
        }),
        headers: {
          accept: "application/json",
          "content-type": "application/x-www-form-urlencoded",
        },
        method: "POST",
      }),
    );
    const grantedScopes = new Set(token.scope?.split(/\s+/u) ?? []);
    if (
      !grantedScopes.has(GMAIL_SEND_SCOPE) ||
      token.refresh_token === undefined
    ) {
      throw new ApplicationError(
        "GMAIL_OAUTH_SCOPE_INSUFFICIENT",
        "Offline Gmail send access was not granted.",
        422,
      );
    }
    const userInfoResponse = await this.http.fetch(this.userInfoEndpoint, {
      headers: {
        accept: "application/json",
        authorization: `Bearer ${token.access_token}`,
      },
      method: "GET",
    });
    const userInfo = userInfoSchema.safeParse(
      userInfoResponse.ok ? await userInfoResponse.json() : null,
    );
    if (
      !userInfo.success ||
      !userInfo.data.email_verified ||
      userInfo.data.email.toLowerCase() !== sender.normalizedEmail
    ) {
      throw new ApplicationError(
        "GMAIL_OAUTH_ACCOUNT_MISMATCH",
        "The authorized Google account does not match the sender identity.",
        422,
      );
    }
    const updated = await this.senderIdentities.setCredentials(
      scope,
      sender.id,
      sender.version,
      {
        oauthScopes: [...grantedScopes],
        oauthSubject: userInfo.data.sub,
        refreshToken: this.vault.encrypt(
          token.refresh_token,
          refreshTokenContext(scope, sender.id),
        ),
        status: "active",
      },
    );
    this.accessTokens.set(sender.id, {
      expiresAt: this.now().getTime() + token.expires_in * 1_000,
      token: token.access_token,
    });
    return { returnPath: state.returnPath, senderIdentity: updated };
  }

  public getAccessToken(sender: SenderIdentity): Promise<string> {
    const cached = this.accessTokens.get(sender.id);
    if (
      cached !== undefined &&
      cached.expiresAt - this.now().getTime() > 60_000
    ) {
      return Promise.resolve(cached.token);
    }
    const activeRefresh = this.refreshes.get(sender.id);
    if (activeRefresh !== undefined) {
      return activeRefresh.then(({ token }) => token);
    }
    const refresh = this.refreshAccessToken(sender).finally(() => {
      this.refreshes.delete(sender.id);
    });
    this.refreshes.set(sender.id, refresh);
    return refresh.then(({ token }) => token);
  }

  public invalidateAccessToken(senderIdentityId: string): void {
    this.accessTokens.delete(senderIdentityId);
  }

  private async refreshAccessToken(
    sender: SenderIdentity,
  ): Promise<CachedAccessToken> {
    if (
      sender.encryptedRefreshToken === null ||
      sender.refreshTokenAuthTag === null ||
      sender.refreshTokenIv === null ||
      sender.credentialKeyVersion === null
    ) {
      throw new ApplicationError(
        "GMAIL_REFRESH_TOKEN_MISSING",
        "The Gmail sender must be reauthorized.",
        422,
      );
    }
    const scope = {
      organizationId: sender.organizationId,
      workspaceId: sender.workspaceId,
    };
    const refreshToken = this.vault.decrypt(
      {
        authTag: sender.refreshTokenAuthTag,
        ciphertext: sender.encryptedRefreshToken,
        iv: sender.refreshTokenIv,
        keyVersion: sender.credentialKeyVersion,
      },
      refreshTokenContext(scope, sender.id),
    );
    const token = await parseTokenResponse(
      await this.http.fetch(this.tokenEndpoint, {
        body: new URLSearchParams({
          client_id: this.options.clientId,
          client_secret: this.options.clientSecret,
          grant_type: "refresh_token",
          refresh_token: refreshToken,
        }),
        headers: {
          accept: "application/json",
          "content-type": "application/x-www-form-urlencoded",
        },
        method: "POST",
      }),
    );
    const cached = {
      expiresAt: this.now().getTime() + token.expires_in * 1_000,
      token: token.access_token,
    };
    this.accessTokens.set(sender.id, cached);
    return cached;
  }
}
