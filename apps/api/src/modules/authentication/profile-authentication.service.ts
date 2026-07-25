import type {
  AuthenticatedUserResponse,
  AuthenticationContextResponse,
} from "@outreach-iq/shared-types";

import type { ProfileUpdateInput } from "./authentication.schemas.js";
import type { AuthenticationServiceDependencies } from "./authentication.service.types.js";
import {
  toAuthenticationContextResponse,
  toTenantContext,
  type AuthenticatedRequestContext,
  type RequestMetadata,
} from "./authentication.types.js";

export class ProfileAuthenticationService {
  public constructor(
    private readonly dependencies: AuthenticationServiceDependencies,
  ) {}

  public async updateProfile(
    input: ProfileUpdateInput,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<AuthenticatedUserResponse> {
    const user = await this.dependencies.identityRepository.updateProfile(
      context.user.id,
      {
        ...(input.image === undefined ? {} : { image: input.image }),
        ...(input.name === undefined ? {} : { name: input.name }),
      },
    );
    await this.dependencies.audit.record(
      {
        action: "auth.profile_updated",
        outcome: "success",
        tenant: toTenantContext(context),
      },
      request,
    );

    return {
      email: user.email,
      emailVerified: user.emailVerified,
      id: user.id,
      image: user.image,
      name: user.name,
    };
  }

  public getContext(
    context: AuthenticatedRequestContext,
  ): AuthenticationContextResponse {
    return toAuthenticationContextResponse(context);
  }
}
