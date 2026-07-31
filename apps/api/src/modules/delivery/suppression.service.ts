import type {
  AiTenantScope,
  SuppressionRepository,
  SuppressionReason,
  WorkspaceSuppression,
} from "@outreach-iq/database";

import { ApplicationError } from "../../shared/errors/application-error.js";
import type { RecipientHasher } from "./recipient-hasher.js";

export class SuppressionService {
  public constructor(
    private readonly suppressions: SuppressionRepository,
    private readonly hasher: RecipientHasher,
  ) {}

  public async assertAllowed(
    scope: AiTenantScope,
    email: string,
    repository: SuppressionRepository = this.suppressions,
  ): Promise<void> {
    const emailHash = this.hasher.hash(email);
    const [global, workspace] = await Promise.all([
      repository.findActiveGlobal(emailHash),
      repository.findActiveWorkspace(scope, emailHash),
    ]);
    if (global !== null || workspace !== null) {
      throw new ApplicationError(
        "DELIVERY_RECIPIENT_SUPPRESSED",
        "The recipient is suppressed and cannot receive email.",
        422,
      );
    }
  }

  public findActiveWorkspace(
    scope: AiTenantScope,
    email: string,
    repository: SuppressionRepository = this.suppressions,
  ): Promise<WorkspaceSuppression | null> {
    return repository.findActiveWorkspace(scope, this.hasher.hash(email));
  }

  public add(
    scope: AiTenantScope,
    input: {
      readonly email: string;
      readonly notes: string | null;
      readonly reason: SuppressionReason;
      readonly source: string;
      readonly sourceReference: string | null;
    },
    repository: SuppressionRepository = this.suppressions,
  ): Promise<WorkspaceSuppression> {
    const normalizedEmail = this.hasher.normalize(input.email);
    return repository.createWorkspace({
      ...scope,
      emailHash: this.hasher.hash(normalizedEmail),
      normalizedEmail,
      notes: input.notes,
      reason: input.reason,
      source: input.source,
      sourceReference: input.sourceReference,
    });
  }
}
