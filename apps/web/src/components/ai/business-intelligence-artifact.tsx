"use client";

import { Clock3, Coins, FileCheck2, Gauge, GitBranch } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingRows } from "@/components/ui/feedback";
import { aiApi, type AiArtifactView } from "@/lib/ai-api";
import { leadsApi } from "@/lib/leads-api";

export type IntelligenceView =
  | "company-profile"
  | "pain-points"
  | "opportunities"
  | "offers"
  | "strategy"
  | "persona"
  | "communication-style";

const views: readonly {
  readonly label: string;
  readonly path: IntelligenceView;
}[] = [
  { label: "Company profile", path: "company-profile" },
  { label: "Pain points", path: "pain-points" },
  { label: "Opportunities", path: "opportunities" },
  { label: "Offer matching", path: "offers" },
  { label: "Strategy", path: "strategy" },
  { label: "Persona", path: "persona" },
  { label: "Communication style", path: "communication-style" },
];

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const titleCase = (value: string): string =>
  value
    .replaceAll(/([a-z])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ")
    .replace(/^\w/, (character) => character.toUpperCase());

const formatDate = (value: string): string =>
  new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

const EvidenceLinks = ({
  evidenceIds,
}: {
  readonly evidenceIds: readonly string[];
}): React.JSX.Element | null =>
  evidenceIds.length === 0 ? null : (
    <div className="mt-3 flex flex-wrap gap-2">
      {evidenceIds.map((evidenceId) => (
        <Link
          className="text-primary hover:bg-primary/5 rounded-md border px-2 py-1 font-mono text-[11px]"
          href={`/research/evidence/${evidenceId}`}
          key={evidenceId}
        >
          evidence {evidenceId.slice(0, 8)}
        </Link>
      ))}
    </div>
  );

const StructuredValue = ({
  label,
  value,
}: {
  readonly label: string;
  readonly value: unknown;
}): React.JSX.Element => {
  if (Array.isArray(value)) {
    const items: readonly unknown[] = value;
    return (
      <section>
        <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
          {titleCase(label)}
        </h3>
        <div className="mt-3 space-y-3">
          {items.length === 0 ? (
            <p className="text-muted-foreground text-sm">No findings.</p>
          ) : (
            items.map((item, index) => (
              <Card className="p-4" key={`${label}-${index}`}>
                <StructuredValue label={`Item ${index + 1}`} value={item} />
              </Card>
            ))
          )}
        </div>
      </section>
    );
  }
  if (isRecord(value)) {
    const confidence =
      typeof value.confidence === "number" ? value.confidence : null;
    const evidenceIds = Array.isArray(value.evidenceIds)
      ? value.evidenceIds.filter(
          (item): item is string => typeof item === "string",
        )
      : [];
    const entries = Object.entries(value).filter(
      ([key]) => key !== "confidence" && key !== "evidenceIds",
    );
    return (
      <section>
        {label.startsWith("Item ") ? null : (
          <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
            {titleCase(label)}
          </h3>
        )}
        {confidence === null ? null : (
          <div className="mt-2 flex items-center gap-3">
            <div className="bg-muted h-2 w-32 overflow-hidden rounded-full">
              <div
                className="bg-primary h-full rounded-full"
                style={{ width: `${Math.round(confidence * 100)}%` }}
              />
            </div>
            <span className="text-muted-foreground text-xs">
              {Math.round(confidence * 100)}% confidence
            </span>
          </div>
        )}
        <div className="mt-3 grid gap-4">
          {entries.map(([key, nested]) => (
            <StructuredValue key={key} label={key} value={nested} />
          ))}
        </div>
        <EvidenceLinks evidenceIds={evidenceIds} />
      </section>
    );
  }
  return (
    <div>
      <p className="text-muted-foreground text-xs font-medium">
        {titleCase(label)}
      </p>
      <p className="mt-1 text-sm leading-6">{formatPrimitive(value)}</p>
    </div>
  );
};

function formatPrimitive(value: unknown): string {
  if (value === null || value === undefined) return "Unknown";
  if (typeof value === "string") return value;
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return String(value);
  }
  if (typeof value === "symbol") return value.description ?? "Symbol";
  return "Unsupported structured value";
}

const Metric = ({
  icon: Icon,
  label,
  value,
}: {
  readonly icon: typeof Clock3;
  readonly label: string;
  readonly value: string;
}): React.JSX.Element => (
  <Card className="p-4">
    <div className="text-muted-foreground flex items-center gap-2 text-xs">
      <Icon className="size-4" />
      {label}
    </div>
    <p className="mt-2 text-sm font-semibold">{value}</p>
  </Card>
);

export const BusinessIntelligenceArtifact = ({
  companyId,
  view,
}: {
  readonly companyId: string;
  readonly view: IntelligenceView;
}): React.JSX.Element => {
  const [companyName, setCompanyName] = useState("Company");
  const [artifact, setArtifact] = useState<AiArtifactView | null>(null);
  const [history, setHistory] = useState<readonly AiArtifactView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const [company, latest, artifactHistory] = await Promise.all([
        leadsApi.getCompany(companyId),
        aiApi.getLatestArtifact(companyId, view),
        aiApi.listArtifactHistory(companyId),
      ]);
      setCompanyName(company.name);
      setArtifact(latest);
      setHistory(artifactHistory.items);
    } catch (reason: unknown) {
      const message =
        reason instanceof Error
          ? reason.message
          : "Could not load business intelligence.";
      if (message.toLowerCase().includes("not found")) {
        setArtifact(null);
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  }, [companyId, view]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const currentLabel =
    views.find(({ path }) => path === view)?.label ?? "Intelligence";

  return (
    <>
      <PageHeader
        description={`${currentLabel} generated from tenant-scoped research evidence. Outputs are immutable and remain linked to their source evidence.`}
        eyebrow={companyName}
        title={currentLabel}
      />
      <nav
        aria-label="Intelligence views"
        className="mb-6 flex gap-2 overflow-x-auto pb-2"
      >
        {views.map((item) => (
          <Link
            className={
              item.path === view
                ? "bg-primary text-primary-foreground shrink-0 rounded-lg px-3 py-2 text-sm font-medium"
                : "bg-card text-muted-foreground hover:text-foreground shrink-0 rounded-lg border px-3 py-2 text-sm font-medium"
            }
            href={`/ai/intelligence/${companyId}/${item.path}`}
            key={item.path}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      {error === null ? null : (
        <div className="mb-5">
          <ErrorState message={error} />
        </div>
      )}
      {loading ? (
        <Card>
          <LoadingRows />
        </Card>
      ) : artifact === null ? (
        <Card>
          <EmptyState
            description={`Run the ${currentLabel.toLowerCase()} agent through the protected AI API after research evidence is available.`}
            title={`No ${currentLabel.toLowerCase()} artifact yet`}
          />
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Metric
              icon={FileCheck2}
              label="Agent / version"
              value={`${artifact.agentName} v${artifact.agentVersion}`}
            />
            <Metric
              icon={Gauge}
              label="Model"
              value={`${artifact.provider} / ${artifact.model}`}
            />
            <Metric
              icon={Clock3}
              label="Latency"
              value={
                artifact.latencyMs === null
                  ? "Not recorded"
                  : `${artifact.latencyMs.toLocaleString()} ms`
              }
            />
            <Metric
              icon={Coins}
              label="Estimated cost"
              value={`$${artifact.estimatedCost.toFixed(4)}`}
            />
            <Metric
              icon={GitBranch}
              label="Dependencies"
              value={String(artifact.dependencyArtifactIds.length)}
            />
          </div>
          <Card className="p-5 sm:p-6">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b pb-4">
              <div>
                <h2 className="font-semibold">Validated structured output</h2>
                <p className="text-muted-foreground mt-1 text-xs">
                  Prompt {artifact.promptVersionId.slice(0, 8)} ·{" "}
                  {artifact.totalTokens.toLocaleString()} tokens
                </p>
              </div>
              <Badge>{artifact.fallback ? "fallback" : "validated"}</Badge>
            </div>
            <StructuredValue label="output" value={artifact.output} />
            <div className="mt-6 border-t pt-4">
              <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                Execution evidence
              </p>
              <EvidenceLinks evidenceIds={artifact.evidenceIds} />
            </div>
          </Card>
          <Card className="overflow-hidden">
            <div className="border-b p-5">
              <h2 className="font-semibold">Append-only history</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Previous strategy artifacts are retained for provenance.
              </p>
            </div>
            {history.length === 0 ? (
              <EmptyState
                description="This artifact is the first saved intelligence result."
                title="No prior versions"
              />
            ) : (
              <div className="divide-y">
                {history.map((item) => (
                  <Link
                    className="hover:bg-muted/40 flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
                    href={`/ai/executions/${item.executionId}`}
                    key={item.id}
                  >
                    <span>
                      <span className="font-medium">
                        {titleCase(item.artifactType)}
                      </span>
                      <span className="text-muted-foreground ml-2">
                        {formatDate(item.createdAt)}
                      </span>
                    </span>
                    <span className="text-muted-foreground">
                      ${item.estimatedCost.toFixed(4)} ·{" "}
                      {item.totalTokens.toLocaleString()} tokens
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </>
  );
};
