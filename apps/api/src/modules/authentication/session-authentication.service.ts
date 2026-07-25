import type {
  AuthenticationContextResponse,
  AuthenticationMessageResponse,
} from "@outreach-iq/shared-types";

import { ApplicationError } from "../../shared/errors/application-error.js";
import {
  authenticationFailure,
  invalidSession,
} from "./authentication.errors.js";
import { AuthenticationGatewayError } from "./authentication.gateway.js";
import type { LoginInput } from "./authentication.schemas.js";
import type {
  AuthenticationCommandResult,
  AuthenticationServiceDependencies,
} from "./authentication.service.types.js";
import {
  toAuthenticationContextResponse,
  toTenantContext,
  type AuthenticatedRequestContext,
  type RequestMetadata,
} from "./authentication.types.js";
import { fingerprintSensitiveValue } from "./security-audit.service.js";

export class SessionAuthenticationService {
  public constructor(
    private readonly dependencies: AuthenticationServiceDependencies,
  ) {}

  public async login(
    input: LoginInput,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationCommandResult<AuthenticationContextResponse>> {
    try {
      const result = await this.dependencies.gateway.signIn(
        input.email,
        input.password,
        input.rememberMe,
        headers,
      );
      const session =
        await this.dependencies.repositories.sessions.findActiveByToken(
          result.result.sessionToken,
        );
      const tenant =
        session === null ||
        session.activeOrganizationId === null ||
        session.activeWorkspaceId === null
          ? null
          : await this.dependencies.identityRepository.resolveTenantContext(
              result.result.user.id,
              session.activeOrganizationId,
              session.activeWorkspaceId,
            );

      if (session === null || tenant === null) {
        if (session !== null) {
          await this.dependencies.repositories.sessions.revoke(session.id);
        }
        throw invalidSession();
      }

      await this.dependencies.audit.record(
        { action: "auth.login", outcome: "success", tenant },
        request,
      );

      return {
        data: toAuthenticationContextResponse({
          ...tenant,
          correlationId: request.correlationId,
          requestId: request.requestId,
          session: {
            expiresAt: session.expiresAt.toISOString(),
            id: session.id,
          },
        }),
        headers: result.headers,
      };
    } catch (error: unknown) {
      await this.dependencies.audit.record(
        {
          action: "auth.login",
          metadata: {
            emailFingerprint: fingerprintSensitiveValue(input.email),
          },
          outcome: "failure",
        },
        request,
      );

      if (
        error instanceof AuthenticationGatewayError ||
        error instanceof ApplicationError
      ) {
        throw authenticationFailure();
      }
      throw error;
    }
  }

  public async logout(
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationCommandResult<AuthenticationMessageResponse>> {
    const result = await this.dependencies.gateway.signOut(headers);
    await this.auditContext("auth.logout", context, request);

    return {
      data: { message: "The current session has been revoked." },
      headers: result.headers,
    };
  }

  public async logoutAll(
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationCommandResult<AuthenticationMessageResponse>> {
    const result = await this.dependencies.gateway.revokeAllSessions(headers);
    await this.auditContext("auth.session_revocation", context, request);

    return {
      data: { message: "All sessions have been revoked." },
      headers: result.headers,
    };
  }

  private async auditContext(
    action: string,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<void> {
    await this.dependencies.audit.record(
      {
        action,
        outcome: "success",
        tenant: toTenantContext(context),
      },
      request,
    );
  }
}
