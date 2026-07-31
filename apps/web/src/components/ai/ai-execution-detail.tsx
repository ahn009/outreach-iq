"use client";

import { Ban, Clock3, Database, Fingerprint } from "lucide-react";
import { useEffect, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingRows } from "@/components/ui/feedback";
import { aiApi } from "@/lib/ai-api";

type Detail = Awaited<ReturnType<typeof aiApi.getExecution>>;

export const AiExecutionDetail = ({
  id,
}: {
  readonly id: string;
}): React.JSX.Element => {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void aiApi
        .getExecution(id)
        .then(setDetail)
        .catch((reason: unknown) =>
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not load execution.",
          ),
        );
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [id]);

  const cancel = async (): Promise<void> => {
    try {
      await aiApi.cancelExecution(id);
      setDetail(await aiApi.getExecution(id));
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Cancellation failed.",
      );
    }
  };

  return (
    <>
      <PageHeader
        actions={
          detail === null ||
          [
            "cancelled",
            "failed",
            "succeeded",
            "succeeded_with_fallback",
            "timed_out",
          ].includes(detail.execution.status) ? null : (
            <Button onClick={() => void cancel()} variant="outline">
              <Ban />
              Cancel execution
            </Button>
          )
        }
        description="Immutable events, evidence lineage, output, and temporary execution memory."
        eyebrow="AI execution"
        title={detail?.execution.agentName ?? "Execution details"}
      />
      {error === null ? null : <ErrorState message={error} />}
      {detail === null ? (
        <Card>
          <LoadingRows />
        </Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
          <div className="space-y-5">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Execution output</h2>
                <Badge>{detail.execution.status.replaceAll("_", " ")}</Badge>
              </div>
              <pre className="bg-muted mt-4 max-h-[560px] overflow-auto rounded-lg p-4 text-xs whitespace-pre-wrap">
                {JSON.stringify(detail.execution.output, null, 2)}
              </pre>
            </Card>
            <Card className="p-5">
              <h2 className="flex items-center gap-2 font-semibold">
                <Clock3 className="text-primary size-4" />
                Event timeline
              </h2>
              <ol className="mt-5 space-y-4 border-l pl-5">
                {detail.events.map((event) => (
                  <li key={event.id}>
                    <p className="text-sm font-medium">
                      {event.sequence}. {event.type.replaceAll("_", " ")}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {new Date(event.occurredAt).toLocaleString()} · attempt{" "}
                      {event.attempt}
                    </p>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
          <div className="space-y-5">
            <Card className="p-5">
              <h2 className="flex items-center gap-2 font-semibold">
                <Fingerprint className="text-primary size-4" />
                Accounting
              </h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Provider / model</dt>
                  <dd>
                    {detail.execution.provider ?? "—"} /{" "}
                    {detail.execution.model ?? "—"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Tokens</dt>
                  <dd>{detail.execution.totalTokens.toLocaleString()}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Retries</dt>
                  <dd>{detail.execution.retryCount}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Cost</dt>
                  <dd>${detail.execution.estimatedCost.toFixed(6)}</dd>
                </div>
              </dl>
            </Card>
            <Card className="p-5">
              <h2 className="flex items-center gap-2 font-semibold">
                <Database className="text-primary size-4" />
                Evidence and memory
              </h2>
              <p className="text-muted-foreground mt-3 text-sm">
                {detail.evidenceIds.length} evidence references ·{" "}
                {detail.memory.length} unexpired memory entries
              </p>
              <div className="mt-4 space-y-2">
                {detail.evidenceIds.map((evidenceId) => (
                  <code
                    className="bg-muted block overflow-hidden rounded p-2 text-xs text-ellipsis"
                    key={evidenceId}
                  >
                    {evidenceId}
                  </code>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}
    </>
  );
};
