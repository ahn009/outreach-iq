import {
  authenticatedSessionResponseSchema,
  authenticatedUserResponseSchema,
  authenticationContextResponseSchema,
  authenticationMessageResponseSchema,
  registrationResponseSchema,
  type ApiError,
  type AuthenticatedSessionResponse,
  type AuthenticatedUserResponse,
  type AuthenticationContextResponse,
  type AuthenticationMessageResponse,
  type RegistrationResponse,
} from "@outreach-iq/shared-types";
import { z } from "zod";

const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    details: z.array(z.unknown()).optional(),
    message: z.string(),
  }),
});

const successEnvelope = <Schema extends z.ZodType>(
  schema: Schema,
): z.ZodObject<{ data: Schema }> => z.object({ data: schema });

export class AuthenticationApiError extends Error {
  public constructor(
    public readonly apiError: ApiError,
    public readonly statusCode: number,
  ) {
    super(apiError.message);
    this.name = "AuthenticationApiError";
  }
}

export interface RegisterCommand {
  readonly email: string;
  readonly name: string;
  readonly organizationName: string;
  readonly password: string;
  readonly workspaceName?: string;
}

export interface LoginCommand {
  readonly email: string;
  readonly password: string;
  readonly rememberMe?: boolean;
}

export interface ChangePasswordCommand {
  readonly currentPassword: string;
  readonly newPassword: string;
  readonly revokeOtherSessions?: boolean;
}

export interface AuthenticationApiClient {
  changePassword(
    command: ChangePasswordCommand,
  ): Promise<AuthenticationMessageResponse>;
  forgotPassword(email: string): Promise<AuthenticationMessageResponse>;
  getMe(): Promise<AuthenticationContextResponse>;
  getSession(): Promise<AuthenticatedSessionResponse>;
  login(command: LoginCommand): Promise<AuthenticationContextResponse>;
  logout(): Promise<AuthenticationMessageResponse>;
  logoutAll(): Promise<AuthenticationMessageResponse>;
  register(command: RegisterCommand): Promise<RegistrationResponse>;
  resetPassword(
    token: string,
    newPassword: string,
  ): Promise<AuthenticationMessageResponse>;
  updateProfile(update: {
    readonly image?: string | null;
    readonly name?: string;
  }): Promise<AuthenticatedUserResponse>;
  verifyEmail(token: string): Promise<AuthenticationMessageResponse>;
}

export const createAuthenticationApiClient = (
  baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ??
    "http://localhost:4000/api/v1",
): AuthenticationApiClient => {
  const request = async <Schema extends z.ZodType>(
    path: string,
    schema: Schema,
    init: RequestInit = {},
  ): Promise<z.output<Schema>> => {
    const response = await fetch(`${baseUrl}/auth${path}`, {
      ...init,
      credentials: "include",
      headers: {
        ...(init.body === undefined
          ? {}
          : { "content-type": "application/json" }),
        ...init.headers,
      },
    });
    const payload: unknown = await response.json();

    if (!response.ok) {
      const parsedError = errorEnvelopeSchema.safeParse(payload);
      throw new AuthenticationApiError(
        parsedError.success
          ? {
              code: parsedError.data.error.code,
              message: parsedError.data.error.message,
              ...(parsedError.data.error.details === undefined
                ? {}
                : { details: parsedError.data.error.details }),
            }
          : {
              code: "INVALID_API_RESPONSE",
              message: "The authentication API returned an invalid response.",
            },
        response.status,
      );
    }

    const parsed = successEnvelope(schema).parse(payload) as {
      readonly data: z.output<Schema>;
    };
    return parsed.data;
  };

  const post = <Schema extends z.ZodType>(
    path: string,
    schema: Schema,
    body?: object,
  ): Promise<z.output<Schema>> =>
    request(path, schema, {
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      method: "POST",
    });

  return {
    changePassword: (command) =>
      post("/change-password", authenticationMessageResponseSchema, command),
    forgotPassword: (email) =>
      post("/forgot-password", authenticationMessageResponseSchema, { email }),
    getMe: () => request("/me", authenticationContextResponseSchema),
    getSession: () => request("/session", authenticatedSessionResponseSchema),
    login: (command) =>
      post("/login", authenticationContextResponseSchema, command),
    logout: () => post("/logout", authenticationMessageResponseSchema),
    logoutAll: () => post("/logout-all", authenticationMessageResponseSchema),
    register: (command) =>
      post("/register", registrationResponseSchema, command),
    resetPassword: (token, newPassword) =>
      post("/reset-password", authenticationMessageResponseSchema, {
        newPassword,
        token,
      }),
    updateProfile: (update) =>
      request("/profile", authenticatedUserResponseSchema, {
        body: JSON.stringify(update),
        method: "PATCH",
      }),
    verifyEmail: (token) =>
      post("/verify-email", authenticationMessageResponseSchema, { token }),
  };
};
