import type {
  AiExecutionMemory,
  AiMemoryRepository,
  AiTenantScope,
  Prisma,
} from "@outreach-iq/database";

export class ExecutionMemory {
  public constructor(
    private readonly repository: AiMemoryRepository,
    private readonly ttlMs: number,
  ) {}

  public list(
    scope: AiTenantScope,
    executionId: string,
    now: Date = new Date(),
  ): Promise<readonly AiExecutionMemory[]> {
    return this.repository.list(scope, executionId, now);
  }

  public async remember(
    scope: AiTenantScope,
    executionId: string,
    key: string,
    value: Prisma.InputJsonValue,
    now: Date = new Date(),
  ): Promise<AiExecutionMemory> {
    return this.repository.upsert({
      ...scope,
      executionId,
      expiresAt: new Date(now.getTime() + this.ttlMs),
      key,
      value,
    });
  }

  public deleteExpired(
    scope: AiTenantScope,
    now: Date = new Date(),
  ): Promise<number> {
    return this.repository.deleteExpired(scope, now);
  }
}
