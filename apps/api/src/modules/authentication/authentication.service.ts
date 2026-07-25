import type {
  AuthenticatedUserResponse,
  AuthenticationContextResponse,
  AuthenticationMessageResponse,
  RegistrationResponse,
} from "@outreach-iq/shared-types";

import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  ProfileUpdateInput,
  RegistrationInput,
  ResetPasswordInput,
  VerifyEmailInput,
} from "./authentication.schemas.js";
import { CredentialAuthenticationService } from "./credential-authentication.service.js";
import { ProfileAuthenticationService } from "./profile-authentication.service.js";
import { RegistrationService } from "./registration.service.js";
import { SessionAuthenticationService } from "./session-authentication.service.js";
import type {
  AuthenticationCommandResult,
  AuthenticationServiceDependencies,
} from "./authentication.service.types.js";
import type {
  AuthenticatedRequestContext,
  RequestMetadata,
} from "./authentication.types.js";

export type {
  AuthenticationCommandResult,
  AuthenticationServiceDependencies,
} from "./authentication.service.types.js";

export class AuthenticationService {
  private readonly credentials: CredentialAuthenticationService;
  private readonly profiles: ProfileAuthenticationService;
  private readonly registrations: RegistrationService;
  private readonly sessions: SessionAuthenticationService;

  public constructor(dependencies: AuthenticationServiceDependencies) {
    this.credentials = new CredentialAuthenticationService(dependencies);
    this.profiles = new ProfileAuthenticationService(dependencies);
    this.registrations = new RegistrationService(dependencies);
    this.sessions = new SessionAuthenticationService(dependencies);
  }

  public register(
    input: RegistrationInput,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationCommandResult<RegistrationResponse>> {
    return this.registrations.register(input, request, headers);
  }

  public login(
    input: LoginInput,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationCommandResult<AuthenticationContextResponse>> {
    return this.sessions.login(input, request, headers);
  }

  public logout(
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationCommandResult<AuthenticationMessageResponse>> {
    return this.sessions.logout(context, request, headers);
  }

  public logoutAll(
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationCommandResult<AuthenticationMessageResponse>> {
    return this.sessions.logoutAll(context, request, headers);
  }

  public forgotPassword(
    input: ForgotPasswordInput,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationMessageResponse> {
    return this.credentials.forgotPassword(input, request, headers);
  }

  public resetPassword(
    input: ResetPasswordInput,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationMessageResponse> {
    return this.credentials.resetPassword(input, request, headers);
  }

  public changePassword(
    input: ChangePasswordInput,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationCommandResult<AuthenticationMessageResponse>> {
    return this.credentials.changePassword(input, context, request, headers);
  }

  public verifyEmail(
    input: VerifyEmailInput,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationCommandResult<AuthenticationMessageResponse>> {
    return this.credentials.verifyEmail(input, request, headers);
  }

  public updateProfile(
    input: ProfileUpdateInput,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<AuthenticatedUserResponse> {
    return this.profiles.updateProfile(input, context, request);
  }

  public getContext(
    context: AuthenticatedRequestContext,
  ): AuthenticationContextResponse {
    return this.profiles.getContext(context);
  }
}
