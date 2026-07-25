export interface GatewayUser {
  readonly email: string;
  readonly emailVerified: boolean;
  readonly id: string;
  readonly image: string | null;
  readonly name: string;
}

export interface GatewaySession {
  readonly activeOrganizationId: string | null;
  readonly activeWorkspaceId: string | null;
  readonly expiresAt: Date;
  readonly id: string;
  readonly token: string;
  readonly userId: string;
}

export interface GatewaySessionContext {
  readonly session: GatewaySession;
  readonly user: GatewayUser;
}

export interface GatewayCommandResult<Result> {
  readonly headers: Headers;
  readonly result: Result;
}

export interface SignInResult {
  readonly sessionToken: string;
  readonly user: GatewayUser;
}

export interface AuthenticationGateway {
  changePassword(
    currentPassword: string,
    newPassword: string,
    revokeOtherSessions: boolean,
    headers: Headers,
  ): Promise<GatewayCommandResult<void>>;
  getSession(headers: Headers): Promise<GatewaySessionContext | null>;
  requestPasswordReset(email: string, headers: Headers): Promise<void>;
  resetPassword(
    token: string,
    newPassword: string,
    headers: Headers,
  ): Promise<void>;
  revokeAllSessions(headers: Headers): Promise<GatewayCommandResult<void>>;
  signIn(
    email: string,
    password: string,
    rememberMe: boolean,
    headers: Headers,
  ): Promise<GatewayCommandResult<SignInResult>>;
  signOut(headers: Headers): Promise<GatewayCommandResult<void>>;
  signUp(
    email: string,
    name: string,
    password: string,
    headers: Headers,
  ): Promise<GatewayUser>;
  verifyEmail(
    token: string,
    headers: Headers,
  ): Promise<GatewayCommandResult<void>>;
}

export class AuthenticationGatewayError extends Error {
  public constructor(
    public readonly statusCode: number,
    message = "Authentication provider operation failed.",
  ) {
    super(message);
    this.name = "AuthenticationGatewayError";
  }
}
