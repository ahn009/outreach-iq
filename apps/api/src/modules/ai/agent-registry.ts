import type { AgentMetadata, AiAgent } from "./agent-contracts.js";
import { AiRuntimeError } from "./ai.errors.js";

export class AgentRegistry {
  private readonly agents = new Map<string, AiAgent>();

  public register(agent: AiAgent): void {
    if (this.agents.has(agent.metadata.name)) {
      throw new AiRuntimeError(
        "AI_AGENT_DUPLICATE",
        `Agent ${agent.metadata.name} is already registered.`,
        "configuration",
        false,
      );
    }
    this.agents.set(agent.metadata.name, agent);
    try {
      this.assertDependencyGraph(false);
    } catch (error: unknown) {
      this.agents.delete(agent.metadata.name);
      throw error;
    }
  }

  public get(name: string): AiAgent {
    const agent = this.agents.get(name);
    if (agent === undefined) {
      throw new AiRuntimeError(
        "AI_AGENT_NOT_FOUND",
        `Agent ${name} is not registered.`,
        "configuration",
        false,
      );
    }
    return agent;
  }

  public list(): readonly AgentMetadata[] {
    return [...this.agents.values()]
      .map(({ metadata }) => metadata)
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  public validate(): void {
    this.assertDependencyGraph(true);
  }

  private assertDependencyGraph(requireAllDependencies: boolean): void {
    const visited = new Set<string>();
    const active = new Set<string>();

    const visit = (name: string): void => {
      if (active.has(name)) {
        throw new AiRuntimeError(
          "AI_AGENT_DEPENDENCY_CYCLE",
          `Agent dependency cycle detected at ${name}.`,
          "configuration",
          false,
        );
      }
      if (visited.has(name)) return;
      active.add(name);
      const agent = this.agents.get(name);
      if (agent !== undefined) {
        for (const dependency of agent.metadata.dependencies) {
          if (!this.agents.has(dependency)) {
            if (requireAllDependencies) {
              throw new AiRuntimeError(
                "AI_AGENT_DEPENDENCY_MISSING",
                `Agent ${name} depends on unregistered agent ${dependency}.`,
                "configuration",
                false,
              );
            }
            continue;
          }
          visit(dependency);
        }
      }
      active.delete(name);
      visited.add(name);
    };

    for (const name of this.agents.keys()) visit(name);
  }
}
