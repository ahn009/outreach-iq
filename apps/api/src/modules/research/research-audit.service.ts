import type {
  AuditLogRepository,
  CreateAuditLogInput,
} from "@outreach-iq/database";

import type { AuthenticatedRequestContext } from "../authentication/authentication.types.js";
import type { RequestMetadata } from "../authentication/authentication.types.js";

export interface ResearchAuditEvent {
  readonly action: string;
  readonly entityId: string | null;
  readonly entityType: string;
  readonly metadata?: CreateAuditLogInput["metadata"];
  readonly outcome?: "success" | "failure";
}

export class ResearchAuditService {
  public constructor(private readonly repository: AuditLogRepository) {}

  public async record(
    event: ResearchAuditEvent,
    context: AuthenticatedRequestContext,
    request: RequestMetadata,
  ): Promise<void> {
    await this.repository.append({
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
    });
  }
}
