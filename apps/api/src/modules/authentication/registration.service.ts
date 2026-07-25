import { systemRoleTemplates } from "@outreach-iq/database";
import type { RegistrationResponse } from "@outreach-iq/shared-types";

import { ApplicationError } from "../../shared/errors/application-error.js";
import { AuthenticationGatewayError } from "./authentication.gateway.js";
import type { RegistrationInput } from "./authentication.schemas.js";
import type {
  AuthenticationCommandResult,
  AuthenticationServiceDependencies,
} from "./authentication.service.types.js";
import type { RequestMetadata } from "./authentication.types.js";
import { fingerprintSensitiveValue } from "./security-audit.service.js";

const slugify = (value: string, suffix: string): string => {
  const normalized = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return `${normalized.length > 0 ? normalized : "workspace"}-${suffix}`;
};

const registrationResult =
  (): AuthenticationCommandResult<RegistrationResponse> => ({
    data: { status: "verification_required" },
    headers: new Headers(),
  });

export class RegistrationService {
  public constructor(
    private readonly dependencies: AuthenticationServiceDependencies,
  ) {}

  public async register(
    input: RegistrationInput,
    request: RequestMetadata,
    headers: Headers,
  ): Promise<AuthenticationCommandResult<RegistrationResponse>> {
    let createdUserId: string | null = null;

    try {
      const gatewayUser = await this.dependencies.gateway.signUp(
        input.email,
        input.name,
        input.password,
        headers,
      );
      const persistedUser =
        await this.dependencies.identityRepository.findUserById(gatewayUser.id);

      if (persistedUser === null) {
        await this.auditFailure(input.email, request, "existing_identity");
        return registrationResult();
      }

      createdUserId = persistedUser.id;
      await this.provisionTenant(input, persistedUser.id, request);
      return registrationResult();
    } catch (error: unknown) {
      if (createdUserId !== null) {
        await this.dependencies.identityRepository.deleteRegistrationIdentity(
          createdUserId,
        );
      }
      await this.auditFailure(input.email, request);

      if (error instanceof AuthenticationGatewayError) {
        throw new ApplicationError(
          "REGISTRATION_FAILED",
          "Registration could not be completed.",
          error.statusCode === 409 ? 409 : 400,
        );
      }

      throw error;
    }
  }

  private async provisionTenant(
    input: RegistrationInput,
    userId: string,
    request: RequestMetadata,
  ): Promise<void> {
    const suffix = userId.replaceAll("-", "").slice(0, 10);
    await this.dependencies.unitOfWork.execute(async (repositories) => {
      const organization = await repositories.organizations.create({
        name: input.organizationName,
        slug: slugify(input.organizationName, suffix),
      });

      for (const role of systemRoleTemplates) {
        await repositories.roles.create({
          description: role.description,
          isSystem: true,
          key: role.key,
          name: role.name,
          organizationId: organization.id,
          permissions: [...role.permissions],
        });
      }

      const workspace = await repositories.workspaces.create({
        isDefault: true,
        name: input.workspaceName,
        organizationId: organization.id,
        slug: slugify(input.workspaceName, suffix),
      });
      await repositories.memberships.create({
        organizationId: organization.id,
        roleKey: "owner",
        status: "active",
        userId,
      });
      await repositories.auditLogs.append({
        action: "auth.registration",
        actorUserId: userId,
        correlationId: request.correlationId,
        entityId: userId,
        entityType: "authentication",
        ipAddress: request.ipAddress,
        metadata: {},
        organizationId: organization.id,
        outcome: "success",
        requestId: request.requestId,
        userAgent: request.userAgent,
        workspaceId: workspace.id,
      });
    });
  }

  private async auditFailure(
    email: string,
    request: RequestMetadata,
    reason?: string,
  ): Promise<void> {
    await this.dependencies.audit.record(
      {
        action: "auth.registration",
        metadata: {
          emailFingerprint: fingerprintSensitiveValue(email),
          ...(reason === undefined ? {} : { reason }),
        },
        outcome: "failure",
      },
      request,
    );
  }
}
