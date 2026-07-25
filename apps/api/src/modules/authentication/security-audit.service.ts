import { createHash } from "node:crypto";

import type {
  AuditLogRepository,
  CreateAuditLogInput,
  TenantContext,
} from "@outreach-iq/database";

import type { RequestMetadata } from "./authentication.types.js";

export interface SecurityAuditEvent {
  readonly action: string;
  readonly actorUserId?: string | null;
  readonly entityId?: string | null;
  readonly metadata?: CreateAuditLogInput["metadata"];
  readonly outcome: "failure" | "success";
  readonly tenant?: TenantContext;
}

export const fingerprintSensitiveValue = (value: string): string =>
  createHash("sha256").update(value.trim().toLowerCase()).digest("hex");

export class SecurityAuditService {
  public constructor(private readonly repository: AuditLogRepository) {}

  public async record(
    event: SecurityAuditEvent,
    request: RequestMetadata,
  ): Promise<void> {
    await this.repository.append({
      action: event.action,
      actorUserId: event.actorUserId ?? event.tenant?.user.id ?? null,
      correlationId: request.correlationId,
      entityId: event.entityId ?? null,
      entityType: "authentication",
      ipAddress: request.ipAddress,
      metadata: event.metadata ?? {},
      organizationId: event.tenant?.organization.id ?? null,
      outcome: event.outcome,
      requestId: request.requestId,
      userAgent: request.userAgent,
      workspaceId: event.tenant?.workspace.id ?? null,
    });
  }
}
