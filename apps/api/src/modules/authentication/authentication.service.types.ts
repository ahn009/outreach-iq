import type {
  FoundationRepositories,
  FoundationUnitOfWork,
  IdentityRepository,
} from "@outreach-iq/database";

import type { AuthenticationGateway } from "./authentication.gateway.js";
import type { SecurityAuditService } from "./security-audit.service.js";

export interface AuthenticationServiceDependencies {
  readonly audit: SecurityAuditService;
  readonly gateway: AuthenticationGateway;
  readonly identityRepository: IdentityRepository;
  readonly repositories: FoundationRepositories;
  readonly unitOfWork: FoundationUnitOfWork;
}

export interface AuthenticationCommandResult<Result> {
  readonly data: Result;
  readonly headers: Headers;
}
