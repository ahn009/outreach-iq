import type { AiApprovalStatus } from "@outreach-iq/database";

export interface HumanApprovalRequest {
  readonly executionId: string;
  readonly output: unknown;
  readonly promptVersionId: string;
  readonly requestedByUserId: string;
}

export interface HumanApprovalDecision {
  readonly correctedOutput?: unknown;
  readonly decidedByUserId: string;
  readonly notes?: string;
  readonly status: Exclude<AiApprovalStatus, "not_required" | "pending">;
}

export interface HumanApprovalPort {
  requestApproval(request: HumanApprovalRequest): Promise<void>;
  recordDecision(
    executionId: string,
    decision: HumanApprovalDecision,
  ): Promise<void>;
}
