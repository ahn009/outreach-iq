export class OptimisticConcurrencyError extends Error {
  public constructor(
    public readonly entityName: string,
    public readonly entityId: string,
  ) {
    super(
      `${entityName} ${entityId} was changed or deleted by another operation.`,
    );
    this.name = "OptimisticConcurrencyError";
  }
}
