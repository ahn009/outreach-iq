import type { AuthenticationMessageResponse } from "@outreach-iq/shared-types";

import { ApplicationError } from "../../shared/errors/application-error.js";
import { authenticationFailure } from "./authentication.errors.js";
import { AuthenticationGatewayError } from "./authentication.gateway.js";
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  ResetPasswordInput,
  VerifyEmailInput,
} from "./authentication.schemas.js";
import type {
  AuthenticationCommandResult,
  AuthenticationServiceDependencies,
} from "./authentication.service.types.js";
import {
  toTenantContext,
  type AuthenticatedRequestContext,
  type RequestMetadata,
} from "./authentication.types.js";
import { fingerprintSensitiveValue } from "./security-audit.service.js";

export class CredentialAuthenticationService {
  public constructor(
    private readonly dependencies: AuthenticationServiceDependencies,
  ) {}

  public async forgotPassword(
    input: ForgotPasswordInput,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationMessageResponse> {
    const event = {
      action: "auth.password_reset_requested",
      metadata: {
        emailFingerprint: fingerprintSensitiveValue(input.email),
      },
    } as const;

    try {
      await this.dependencies.gateway.requestPasswordReset(
        input.email,
        headers,
      );
      await this.dependencies.audit.record(
        { ...event, outcome: "success" },
        request,
      );
    } catch (error: unknown) {
      await this.dependencies.audit.record(
        { ...event, outcome: "failure" },
        request,
      );
      throw error;
    }

    return {
      message:
        "If the account exists, password reset instructions have been created.",
    };
  }

  public async resetPassword(
    input: ResetPasswordInput,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationMessageResponse> {
    const event = {
      action: "auth.password_reset_completed",
      metadata: {
        tokenFingerprint: fingerprintSensitiveValue(input.token),
      },
    } as const;

    try {
      await this.dependencies.gateway.resetPassword(
        input.token,
        input.newPassword,
        headers,
      );
      await this.dependencies.audit.record(
        { ...event, outcome: "success" },
        request,
      );
    } catch (error: unknown) {
      await this.dependencies.audit.record(
        { ...event, outcome: "failure" },
        request,
      );
      if (error instanceof AuthenticationGatewayError) {
        throw new ApplicationError(
          "INVALID_PASSWORD_RESET",
          "The password reset token is invalid or expired.",
          400,
        );
      }
      throw error;
    }

    return { message: "The password has been reset." };
  }

  public async changePassword(
    input: ChangePasswordInput,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationCommandResult<AuthenticationMessageResponse>> {
    try {
      const result = await this.dependencies.gateway.changePassword(
        input.currentPassword,
        input.newPassword,
        input.revokeOtherSessions,
        headers,
      );
      await this.auditContext("auth.password_changed", context, request);

      return {
        data: { message: "The password has been changed." },
        headers: result.headers,
      };
    } catch (error: unknown) {
      await this.auditContext(
        "auth.password_changed",
        context,
        request,
        "failure",
      );
      if (error instanceof AuthenticationGatewayError) {
        throw authenticationFailure();
      }
      throw error;
    }
  }

  public async verifyEmail(
    input: VerifyEmailInput,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationCommandResult<AuthenticationMessageResponse>> {
    const event = {
      action: "auth.email_verified",
      metadata: {
        tokenFingerprint: fingerprintSensitiveValue(input.token),
      },
    } as const;

    try {
      const result = await this.dependencies.gateway.verifyEmail(
        input.token,
        headers,
      );
      await this.dependencies.audit.record(
        { ...event, outcome: "success" },
        request,
      );
      return {
        data: { message: "The email address has been verified." },
        headers: result.headers,
      };
    } catch (error: unknown) {
      await this.dependencies.audit.record(
        { ...event, outcome: "failure" },
        request,
      );
      if (error instanceof AuthenticationGatewayError) {
        throw new ApplicationError(
          "INVALID_EMAIL_VERIFICATION",
          "The email verification token is invalid or expired.",
          400,
        );
      }
      throw error;
    }
  }

  private async auditContext(
    action: string,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
    outcome: "failure" | "success" = "success",
  ): Promise<void> {
    await this.dependencies.audit.record(
      {
        action,
        outcome,
        tenant: toTenantContext(context),
      },
      request,
    );
  }
}
