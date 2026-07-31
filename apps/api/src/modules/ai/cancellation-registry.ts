export class CancellationRegistry {
  private readonly children = new Map<string, Set<string>>();
  private readonly controllers = new Map<string, AbortController>();
  private readonly parents = new Map<string, string>();

  public register(
    executionId: string,
    parentExecutionId: string | null = null,
  ): AbortSignal {
    const controller = new AbortController();
    this.controllers.set(executionId, controller);
    if (parentExecutionId !== null) {
      this.parents.set(executionId, parentExecutionId);
      const siblings =
        this.children.get(parentExecutionId) ?? new Set<string>();
      siblings.add(executionId);
      this.children.set(parentExecutionId, siblings);
    }
    return controller.signal;
  }

  public cancel(executionId: string): boolean {
    const controller = this.controllers.get(executionId);
    if (controller === undefined) return false;
    controller.abort();
    for (const childId of this.children.get(executionId) ?? []) {
      this.cancel(childId);
    }
    return true;
  }

  public release(executionId: string): void {
    this.controllers.delete(executionId);
    const parentId = this.parents.get(executionId);
    if (parentId !== undefined) {
      const siblings = this.children.get(parentId);
      siblings?.delete(executionId);
      if (siblings?.size === 0) this.children.delete(parentId);
      this.parents.delete(executionId);
    }
    if ((this.children.get(executionId)?.size ?? 0) === 0) {
      this.children.delete(executionId);
    }
  }
}
