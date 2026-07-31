import type {
  AuditLogRepository,
  CreateAuditLogInput,
} from "@outreach-iq/database";

import type { RequestMetadata } from "../authentication/authentication.types.js";
import type { AuthenticatedRequestContext } from "../authentication/authentication.types.js";

export interface AiAuditEvent {
  readonly action: string;
  readonly entityId: string | null;
  readonly entityType: string;
  readonly metadata?: CreateAuditLogInput["metadata"];
  readonly outcome?: "success" | "failure";
}

export class AiAuditService {
  public constructor(private readonly repository: AuditLogRepository) {}

  public record(
    event: AiAuditEvent,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<void> {
    return this.repository
      .append({
        action: event.action,
        actorUserId: context.user.id,
        correlationId: request.correlationId,
        entityId: event.entityId,
        entityType: event.entityType,
        ipAddress: request.ipAddress,
        metadata: event.metadata ?? {},
        organizationId: context.organization.id,
        outcome: event.outcome ?? "success",
        requestId: request.requestId,
        userAgent: request.userAgent,
        workspaceId: context.workspace.id,
      })
      .then(() => undefined);
  }
}
