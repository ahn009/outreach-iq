import type { BetterAuthInstance } from "./better-auth.factory.js";
import { z } from "zod";
import {
  AuthenticationGatewayError,
  type AuthenticationGateway,
  type GatewayCommandResult,
  type GatewaySessionContext,
  type GatewayUser,
  type SignInResult,
} from "./authentication.gateway.js";

const gatewayUserSchema = z.object({
  email: z.email(),
  emailVerified: z.boolean(),
  id: z.uuid(),
  image: z.string().nullable().optional(),
  name: z.string(),
});

const signInResponseSchema = z.object({
  token: z.string().min(1),
  user: gatewayUserSchema,
});

const signUpResponseSchema = z.object({
  user: gatewayUserSchema,
});

const sessionResponseSchema = z
  .object({
    session: z.object({
      activeOrganizationId: z.uuid().nullable().optional(),
      activeWorkspaceId: z.uuid().nullable().optional(),
      expiresAt: z.coerce.date(),
      id: z.uuid(),
      token: z.string().min(1),
      userId: z.uuid(),
    }),
    user: gatewayUserSchema,
  })
  .nullable();

const normalizeUser = (
  user: z.output<typeof gatewayUserSchema>,
): GatewayUser => ({
  email: user.email,
  emailVerified: user.emailVerified,
  id: user.id,
  image: user.image ?? null,
  name: user.name,
});

const responseHeaders = (response: Response): Headers => {
  if (!response.ok) {
    throw new AuthenticationGatewayError(response.status);
  }

  return response.headers;
};

const parseResponse = async <Result>(
  response: Response,
  schema: z.ZodType<Result>,
): Promise<GatewayCommandResult<Result>> => {
  const headers = responseHeaders(response);
  const body: unknown = await response.json();
  const result = schema.parse(body);

  return {
    headers,
    result,
  };
};

export class BetterAuthGateway implements AuthenticationGateway {
  public constructor(private readonly auth: BetterAuthInstance) {}

  public async changePassword(
    currentPassword: string,
    newPassword: string,
    revokeOtherSessions: boolean,
    headers: Headers,
  ): Promise<GatewayCommandResult<void>> {
    const response = await this.auth.api.changePassword({
      asResponse: true,
      body: {
        currentPassword,
        newPassword,
        revokeOtherSessions,
      },
      headers,
    });

    responseHeaders(response);
    return { headers: response.headers, result: undefined };
  }

  public async getSession(
    headers: Headers,
  ): Promise<GatewaySessionContext | null> {
    const response = await this.auth.api.getSession({
      asResponse: true,
      headers,
    });

    if (response.status === 401 || response.status === 404) {
      return null;
    }
    responseHeaders(response);

    const rawBody: unknown = await response.json();
    const body = sessionResponseSchema.parse(rawBody);

    if (body === null) {
      return null;
    }

    return {
      session: {
        activeOrganizationId: body.session.activeOrganizationId ?? null,
        activeWorkspaceId: body.session.activeWorkspaceId ?? null,
        expiresAt: new Date(body.session.expiresAt),
        id: body.session.id,
        token: body.session.token,
        userId: body.session.userId,
      },
      user: normalizeUser(body.user),
    };
  }

  public async requestPasswordReset(
    email: string,
    headers: Headers,
  ): Promise<void> {
    const response = await this.auth.api.requestPasswordReset({
      asResponse: true,
      body: { email },
      headers,
    });
    responseHeaders(response);
  }

  public async resetPassword(
    token: string,
    newPassword: string,
    headers: Headers,
  ): Promise<void> {
    const response = await this.auth.api.resetPassword({
      asResponse: true,
      body: { newPassword, token },
      headers,
    });
    responseHeaders(response);
  }

  public async revokeAllSessions(
    headers: Headers,
  ): Promise<GatewayCommandResult<void>> {
    const response = await this.auth.api.revokeSessions({
      asResponse: true,
      headers,
    });
    responseHeaders(response);
    return { headers: response.headers, result: undefined };
  }

  public async signIn(
    email: string,
    password: string,
    rememberMe: boolean,
    headers: Headers,
  ): Promise<GatewayCommandResult<SignInResult>> {
    const response = await this.auth.api.signInEmail({
      asResponse: true,
      body: { email, password, rememberMe },
      headers,
    });
    const parsed = await parseResponse(response, signInResponseSchema);

    return {
      headers: parsed.headers,
      result: {
        sessionToken: parsed.result.token,
        user: normalizeUser(parsed.result.user),
      },
    };
  }

  public async signOut(headers: Headers): Promise<GatewayCommandResult<void>> {
    const response = await this.auth.api.signOut({
      asResponse: true,
      headers,
    });
    responseHeaders(response);
    return { headers: response.headers, result: undefined };
  }

  public async signUp(
    email: string,
    name: string,
    password: string,
    headers: Headers,
  ): Promise<GatewayUser> {
    const response = await this.auth.api.signUpEmail({
      asResponse: true,
      body: { email, name, password },
      headers,
    });
    const parsed = await parseResponse(response, signUpResponseSchema);

    return normalizeUser(parsed.result.user);
  }

  public async verifyEmail(
    token: string,
    headers: Headers,
  ): Promise<GatewayCommandResult<void>> {
    const response = await this.auth.api.verifyEmail({
      asResponse: true,
      query: { token },
      headers,
    });
    responseHeaders(response);

    return {
      headers: response.headers,
      result: undefined,
    };
  }
}
