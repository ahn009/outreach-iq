export class RecordNotFoundError extends Error {
  public constructor(
    public readonly entityName: string,
    public readonly entityId: string,
  ) {
    super(`${entityName} ${entityId} was not found.`);
    this.name = "RecordNotFoundError";
  }
}
