export interface HealthSnapshot {
  readonly service: "@outreach-iq/api";
  readonly status: "healthy";
  readonly timestamp: string;
  readonly uptimeSeconds: number;
  readonly version: string;
}

export class HealthService {
  public constructor(
    private readonly now: () => Date = () => new Date(),
    private readonly uptime: () => number = () => process.uptime(),
  ) {}

  public getHealth(): HealthSnapshot {
    return {
      service: "@outreach-iq/api",
      status: "healthy",
      timestamp: this.now().toISOString(),
      uptimeSeconds: Math.floor(this.uptime()),
      version: "0.1.0",
    };
  }
}
