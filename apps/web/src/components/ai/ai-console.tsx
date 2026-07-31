"use client";

import {
  Activity,
  Bot,
  Braces,
  CircleDollarSign,
  Clock3,
  Cpu,
  Play,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingRows } from "@/components/ui/feedback";
import {
  aiApi,
  type AiAgentView,
  type AiCostSummary,
  type AiExecutionView,
  type AiModelRouteView,
  type AiPromptView,
} from "@/lib/ai-api";

export type AiConsoleView =
  "agents" | "executions" | "models" | "overview" | "prompts" | "tester";

const formatDate = (value: string): string =>
  new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

const Metric = ({
  label,
  value,
}: {
  readonly label: string;
  readonly value: string;
}): React.JSX.Element => (
  <Card className="p-5">
    <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
      {label}
    </p>
    <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
  </Card>
);

const AgentCatalog = ({
  agents,
}: {
  readonly agents: readonly AiAgentView[];
}): React.JSX.Element => (
  <div className="grid gap-4 lg:grid-cols-2">
    {agents.map((agent) => (
      <Card className="p-5" key={agent.name}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex gap-3">
            <span className="bg-primary/10 text-primary grid size-10 place-items-center rounded-xl">
              <Bot className="size-5" />
            </span>
            <div>
              <h2 className="font-semibold">{agent.name}</h2>
              <p className="text-muted-foreground text-sm">
                v{agent.version} · {agent.description}
              </p>
            </div>
          </div>
          <Badge>{agent.approvalStatus.replaceAll("_", " ")}</Badge>
        </div>
        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Models</dt>
            <dd className="mt-1">{agent.supportedModels.join(", ")}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Runtime policy</dt>
            <dd className="mt-1">
              {agent.timeoutMs / 1_000}s · {agent.retryPolicy.maxAttempts} tries
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Inputs</dt>
            <dd className="mt-1">{agent.requiredInputs.join(", ")}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Outputs</dt>
            <dd className="mt-1">{agent.producedOutputs.join(", ")}</dd>
          </div>
        </dl>
      </Card>
    ))}
  </div>
);

const PromptCatalog = ({
  prompts,
}: {
  readonly prompts: readonly AiPromptView[];
}): React.JSX.Element => (
  <div className="space-y-4">
    {prompts.map((prompt) => (
      <Card className="p-5" key={prompt.id}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold">{prompt.name}</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              {prompt.description}
            </p>
          </div>
          <Badge>{prompt.active ? "active" : "inactive"}</Badge>
        </div>
        <div className="mt-4 space-y-2">
          {prompt.versions.map((version) => (
            <div
              className="bg-muted/60 flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-sm"
              key={version.id}
            >
              <span>
                v{version.versionTag} · {version.variables.length} variables
              </span>
              <code className="text-muted-foreground text-xs">
                {version.contentHash.slice(0, 12)}
              </code>
            </div>
          ))}
        </div>
      </Card>
    ))}
  </div>
);

const ModelCatalog = ({
  models,
}: {
  readonly models: readonly AiModelRouteView[];
}): React.JSX.Element => (
  <div className="overflow-hidden rounded-xl border bg-white">
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="bg-muted/70 text-muted-foreground text-xs uppercase">
          <tr>
            <th className="p-4">Route</th>
            <th className="p-4">Provider / model</th>
            <th className="p-4">Reasoning</th>
            <th className="p-4">Output limit</th>
            <th className="p-4">State</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {models.map((model) => (
            <tr key={model.id}>
              <td className="p-4">
                <p className="font-medium">{model.routeKey}</p>
                <p className="text-muted-foreground text-xs">
                  {model.agentName}
                </p>
              </td>
              <td className="p-4">
                {model.provider} / {model.model}
              </td>
              <td className="p-4">{model.reasoningEffort}</td>
              <td className="p-4">{model.maxOutputTokens.toLocaleString()}</td>
              <td className="p-4">
                <Badge>
                  {model.enabled
                    ? model.isDefault
                      ? "default"
                      : "enabled"
                    : "disabled"}
                </Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const ExecutionHistory = ({
  executions,
}: {
  readonly executions: readonly AiExecutionView[];
}): React.JSX.Element =>
  executions.length === 0 ? (
    <EmptyState
      description="Previewing prompts does not create an execution. Run a configured agent to start the immutable timeline."
      title="No AI executions yet"
    />
  ) : (
    <Card className="overflow-hidden">
      <div className="divide-y">
        {executions.map((execution) => (
          <Link
            className="hover:bg-muted/50 grid gap-3 p-5 transition md:grid-cols-[2fr_1fr_1fr_auto] md:items-center"
            href={`/ai/executions/${execution.id}`}
            key={execution.id}
          >
            <div>
              <p className="font-medium">{execution.agentName}</p>
              <p className="text-muted-foreground text-xs">
                {formatDate(execution.createdAt)}
              </p>
            </div>
            <Badge className="w-fit">
              {execution.status.replaceAll("_", " ")}
            </Badge>
            <span className="text-muted-foreground text-sm">
              {execution.totalTokens.toLocaleString()} tokens
            </span>
            <span className="text-sm">
              ${execution.estimatedCost.toFixed(4)}
            </span>
          </Link>
        ))}
      </div>
    </Card>
  );

const PromptTester = ({
  agents,
}: {
  readonly agents: readonly AiAgentView[];
}): React.JSX.Element => {
  const [agentName, setAgentName] = useState(agents[0]?.name ?? "");
  const [input, setInput] = useState(
    '{\n  "companyId": "",\n  "evidenceIds": []\n}',
  );
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const preview = async (): Promise<void> => {
    setWorking(true);
    setError(null);
    try {
      const parsed: unknown = JSON.parse(input);
      const output = await aiApi.test({
        agentName,
        input: parsed,
        mode: "preview",
      });
      setResult(JSON.stringify(output, null, 2));
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Preview failed.");
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Card className="p-5">
        <label className="text-sm font-medium" htmlFor="agent">
          Registered agent
        </label>
        <select
          className="border-input bg-background mt-2 h-10 w-full rounded-md border px-3 text-sm"
          id="agent"
          onChange={(event) => setAgentName(event.target.value)}
          value={agentName}
        >
          {agents.map((agent) => (
            <option key={agent.name} value={agent.name}>
              {agent.name} v{agent.version}
            </option>
          ))}
        </select>
        <label className="mt-5 block text-sm font-medium" htmlFor="agent-input">
          Structured input
        </label>
        <textarea
          className="border-input bg-background mt-2 min-h-72 w-full rounded-md border p-3 font-mono text-sm"
          id="agent-input"
          onChange={(event) => setInput(event.target.value)}
          spellCheck={false}
          value={input}
        />
        <Button
          className="mt-4"
          disabled={working || agentName.length === 0}
          onClick={() => void preview()}
        >
          <Play />
          {working ? "Validating…" : "Preview prompt"}
        </Button>
      </Card>
      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b p-4 font-medium">
          <Braces className="size-4" />
          Validated preview
        </div>
        <div className="p-5">
          {error === null ? null : <ErrorState message={error} />}
          {result === null && error === null ? (
            <EmptyState
              description="Input is validated, evidence is resolved server-side, and the rendered result never invokes a model in preview mode."
              title="Ready to preview"
            />
          ) : (
            <pre className="bg-muted max-h-[520px] overflow-auto rounded-lg p-4 text-xs whitespace-pre-wrap">
              {result}
            </pre>
          )}
        </div>
      </Card>
    </div>
  );
};

export const AiConsole = ({
  view,
}: {
  readonly view: AiConsoleView;
}): React.JSX.Element => {
  const [agents, setAgents] = useState<readonly AiAgentView[]>([]);
  const [providers, setProviders] = useState<
    readonly { readonly provider: string; readonly ready: boolean }[]
  >([]);
  const [prompts, setPrompts] = useState<readonly AiPromptView[]>([]);
  const [models, setModels] = useState<readonly AiModelRouteView[]>([]);
  const [executions, setExecutions] = useState<readonly AiExecutionView[]>([]);
  const [cost, setCost] = useState<AiCostSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catalog, promptList, modelList, executionPage, costSummary] =
        await Promise.all([
          aiApi.listAgents(),
          aiApi.listPrompts(),
          aiApi.listModels(),
          aiApi.listExecutions(),
          aiApi.costSummary(),
        ]);
      setAgents(catalog.agents);
      setProviders(catalog.providers);
      setPrompts(promptList);
      setModels(modelList);
      setExecutions(executionPage.items);
      setCost(costSummary);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Could not load AI tools.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const titles: Record<AiConsoleView, [string, string]> = {
    agents: [
      "Agent registry",
      "Versioned capabilities, dependencies, model support, and runtime policy.",
    ],
    executions: [
      "Execution history",
      "Tenant-scoped model selections, retries, token usage, and outcomes.",
    ],
    models: [
      "Model configuration",
      "Provider-agnostic routes and immutable per-execution pricing snapshots.",
    ],
    overview: [
      "AI operations",
      "The reusable, evidence-bound orchestration layer for Outreach IQ.",
    ],
    prompts: [
      "Prompt registry",
      "Immutable prompt versions, input contracts, and content fingerprints.",
    ],
    tester: [
      "Prompt tester",
      "Validate agent inputs and inspect resolved prompts without calling a model.",
    ],
  };
  const [title, description] = titles[view];

  return (
    <>
      <PageHeader
        description={description}
        eyebrow="AI framework"
        title={title}
      />
      {error === null ? null : (
        <div className="mb-5">
          <ErrorState message={error} />
        </div>
      )}
      {loading ? (
        <Card>
          <LoadingRows />
        </Card>
      ) : view === "agents" ? (
        <AgentCatalog agents={agents} />
      ) : view === "prompts" ? (
        <PromptCatalog prompts={prompts} />
      ) : view === "models" ? (
        <ModelCatalog models={models} />
      ) : view === "executions" ? (
        <ExecutionHistory executions={executions} />
      ) : view === "tester" ? (
        <PromptTester agents={agents} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Registered agents" value={String(agents.length)} />
            <Metric
              label="Provider readiness"
              value={`${providers.filter(({ ready }) => ready).length}/${providers.length}`}
            />
            <Metric
              label="Total executions"
              value={String(cost?.executionCount ?? 0)}
            />
            <Metric
              label="Estimated cost"
              value={`$${(cost?.estimatedCost ?? 0).toFixed(4)}`}
            />
          </div>
          <div className="grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
            <Card className="p-5">
              <div className="flex items-center gap-2 font-semibold">
                <Activity className="text-primary size-4" />
                Runtime status
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {providers.map((provider) => (
                  <div
                    className="bg-muted/60 flex items-center justify-between rounded-lg p-3 text-sm"
                    key={provider.provider}
                  >
                    <span>{provider.provider}</span>
                    <Badge>{provider.ready ? "ready" : "not configured"}</Badge>
                  </div>
                ))}
              </div>
            </Card>
            <Card className="p-5">
              <div className="flex items-center gap-2 font-semibold">
                <CircleDollarSign className="text-primary size-4" />
                Accounted usage
              </div>
              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Total tokens</dt>
                  <dd>{(cost?.totalTokens ?? 0).toLocaleString()}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Prompt input</dt>
                  <dd>{(cost?.promptTokens ?? 0).toLocaleString()}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Completion</dt>
                  <dd>{(cost?.completionTokens ?? 0).toLocaleString()}</dd>
                </div>
              </dl>
            </Card>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["/ai/agents", Bot, "Agents"],
              ["/ai/prompts", Braces, "Prompts"],
              ["/ai/models", Cpu, "Model routes"],
              ["/ai/executions", Clock3, "Executions"],
            ].map(([href, Icon, label]) => {
              const LinkIcon = Icon as typeof Bot;
              return (
                <Link
                  className="hover:border-primary/40 flex items-center gap-3 rounded-xl border bg-white p-4 text-sm font-medium transition"
                  href={String(href)}
                  key={String(href)}
                >
                  <LinkIcon className="text-primary size-4" />
                  {String(label)}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
};
