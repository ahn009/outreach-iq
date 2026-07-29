"use client";

import { AlertTriangle, CheckCircle2, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingRows } from "@/components/ui/feedback";
import { researchApi, type ResearchJobDetailView } from "@/lib/research-api";

const formatDate = (value: string): string =>
  new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(new Date(value));

export const ResearchJobDetail = ({
  id,
}: {
  readonly id: string;
}): React.JSX.Element => {
  const [detail, setDetail] = useState<ResearchJobDetailView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setDetail(await researchApi.getJob(id));
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not load the research job.",
      );
    }
  }, [id]);
  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  if (error !== null) return <ErrorState message={error} />;
  if (detail === null) return <LoadingRows />;
  const { job } = detail;
  return (
    <>
      <PageHeader
        actions={<Badge>{job.status.replaceAll("_", " ")}</Badge>}
        description={job.rootUrl}
        eyebrow="Research job"
        title="Evidence collection run"
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          ["Sources processed", job.sourcesProcessed],
          ["Immutable snapshots", job.snapshotsCreated],
          ["Evidence-backed facts", job.factsCreated],
        ].map(([label, value]) => (
          <Card className="p-5" key={label}>
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              {label}
            </p>
            <p className="mt-2 text-3xl font-semibold">{value}</p>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="border-b p-5">
            <h2 className="font-semibold">Research timeline</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Every transport attempt, including fallback decisions.
            </p>
          </div>
          <div className="divide-y">
            {detail.attempts.map((attempt) => (
              <div className="flex gap-3 p-4" key={attempt.id}>
                {attempt.status === "succeeded" ? (
                  <CheckCircle2 className="mt-0.5 size-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="mt-0.5 size-4 text-amber-600" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {attempt.requestedUrl}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {attempt.fetchMethod} ·{" "}
                    {attempt.httpStatus ?? "no response"} ·{" "}
                    {attempt.durationMs ?? 0} ms ·{" "}
                    {formatDate(attempt.startedAt)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card className="overflow-hidden">
          <div className="border-b p-5">
            <h2 className="font-semibold">Failure report</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Safe diagnostic summaries; internal errors are not exposed.
            </p>
          </div>
          {detail.errors.length === 0 ? (
            <p className="text-muted-foreground p-5 text-sm">
              No source failures were recorded.
            </p>
          ) : (
            <div className="divide-y">
              {detail.errors.map((failure) => (
                <div className="p-4" key={failure.id}>
                  <div className="flex items-center gap-2">
                    <Badge>{failure.stage}</Badge>
                    <span className="text-xs font-medium">{failure.code}</span>
                  </div>
                  <p className="mt-2 text-sm">{failure.message}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card className="overflow-hidden xl:col-span-2">
          <div className="border-b p-5">
            <h2 className="font-semibold">Snapshots and sources</h2>
          </div>
          <div className="divide-y">
            {detail.snapshots.map((snapshot) => (
              <div
                className="grid gap-3 p-4 md:grid-cols-[minmax(0,2fr)_1fr_auto] md:items-center"
                key={snapshot.id}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {snapshot.canonicalUrl}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {snapshot.contentType} ·{" "}
                    {(snapshot.rawByteLength / 1024).toFixed(1)} KB
                  </p>
                </div>
                <p className="text-muted-foreground text-sm">
                  Quality {Math.round(snapshot.qualityScore * 100)}%
                </p>
                <div className="flex gap-3 text-sm">
                  <Link
                    className="text-primary inline-flex items-center gap-1"
                    href={`/research/sources/${snapshot.sourceId}`}
                  >
                    Source <ExternalLink className="size-3" />
                  </Link>
                  <Link
                    className="text-primary inline-flex items-center gap-1"
                    href={`/research/snapshots/${snapshot.id}`}
                  >
                    Snapshot <ExternalLink className="size-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card className="overflow-hidden xl:col-span-2">
          <div className="border-b p-5">
            <h2 className="font-semibold">Evidence</h2>
          </div>
          {detail.evidence.length === 0 ? (
            <p className="text-muted-foreground p-5 text-sm">
              No factual evidence was extracted.
            </p>
          ) : (
            <div className="divide-y">
              {detail.evidence.map((evidence) => (
                <Link
                  className="hover:bg-muted/50 grid gap-2 p-4 transition md:grid-cols-[1fr_2fr_auto]"
                  href={`/research/evidence/${evidence.id}`}
                  key={evidence.id}
                >
                  <span className="text-sm font-medium">
                    {evidence.evidenceType.replaceAll("_", " ")}
                  </span>
                  <span className="text-muted-foreground line-clamp-2 text-sm">
                    {evidence.excerpt}
                  </span>
                  <span className="text-xs">
                    {Math.round(evidence.confidence * 100)}% confidence
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
};
