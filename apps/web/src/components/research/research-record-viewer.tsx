"use client";

import { ExternalLink } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingRows } from "@/components/ui/feedback";
import {
  researchApi,
  type ResearchEvidenceView,
  type ResearchSnapshotView,
  type ResearchSourceView,
} from "@/lib/research-api";

type ViewerRecord =
  | { readonly kind: "evidence"; readonly value: ResearchEvidenceView }
  | { readonly kind: "snapshot"; readonly value: ResearchSnapshotView }
  | { readonly kind: "source"; readonly value: ResearchSourceView };

export const ResearchRecordViewer = ({
  id,
  kind,
}: {
  readonly id: string;
  readonly kind: ViewerRecord["kind"];
}): React.JSX.Element => {
  const [record, setRecord] = useState<ViewerRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      if (kind === "evidence")
        setRecord({ kind, value: await researchApi.getEvidence(id) });
      else if (kind === "snapshot")
        setRecord({ kind, value: await researchApi.getSnapshot(id) });
      else setRecord({ kind, value: await researchApi.getSource(id) });
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not load research record.",
      );
    }
  }, [id, kind]);
  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  if (error !== null) return <ErrorState message={error} />;
  if (record === null) return <LoadingRows />;
  if (record.kind === "snapshot") {
    const snapshot = record.value;
    return (
      <>
        <PageHeader
          actions={<Badge>{snapshot.fetchMethod}</Badge>}
          description={snapshot.canonicalUrl}
          eyebrow="Immutable evidence artifact"
          title="Snapshot viewer"
        />
        <Card className="mb-5 grid gap-4 p-5 sm:grid-cols-3">
          <div>
            <p className="text-muted-foreground text-xs">Content hash</p>
            <p className="mt-1 font-mono text-xs break-all">
              {snapshot.contentHash}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Quality</p>
            <p className="mt-1 text-sm">
              {Math.round(snapshot.qualityScore * 100)}%
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">HTTP</p>
            <p className="mt-1 text-sm">
              {snapshot.httpStatus} · {snapshot.fetchDurationMs} ms
            </p>
          </div>
        </Card>
        <Card className="overflow-hidden">
          <div className="border-b p-4">
            <h2 className="font-semibold">Extracted Markdown</h2>
          </div>
          <pre className="max-h-[70vh] overflow-auto p-5 font-sans text-sm leading-6 break-words whitespace-pre-wrap">
            {snapshot.extractedMarkdown}
          </pre>
        </Card>
      </>
    );
  }
  if (record.kind === "evidence") {
    const evidence = record.value;
    return (
      <>
        <PageHeader
          actions={
            <Badge>{Math.round(evidence.confidence * 100)}% confidence</Badge>
          }
          description="A factual excerpt with immutable source lineage."
          eyebrow="Evidence record"
          title={evidence.evidenceType.replaceAll("_", " ")}
        />
        <Card className="p-6">
          <blockquote className="border-primary border-l-4 pl-4 text-lg leading-8">
            {evidence.excerpt}
          </blockquote>
          <dl className="mt-6 grid gap-5 sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground text-xs">
                Extraction method
              </dt>
              <dd className="mt-1 text-sm">{evidence.extractionMethod}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">Source</dt>
              <dd className="mt-1">
                <a
                  className="text-primary inline-flex items-center gap-1 text-sm"
                  href={evidence.sourceUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  Open public source <ExternalLink className="size-3" />
                </a>
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground text-xs">Locator</dt>
              <dd className="mt-1 font-mono text-xs break-all">
                {JSON.stringify(evidence.locator)}
              </dd>
            </div>
          </dl>
        </Card>
      </>
    );
  }
  const source = record.value;
  return (
    <>
      <PageHeader
        actions={<Badge>{source.sourceType}</Badge>}
        description={source.normalizedHost}
        eyebrow="Public research source"
        title="Source viewer"
      />
      <Card className="p-6">
        <dl className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground text-xs">Canonical URL</dt>
            <dd className="mt-1 text-sm break-all">{source.canonicalUrl}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Discovery</dt>
            <dd className="mt-1 text-sm">
              {source.discoveryMethod.replaceAll("_", " ")}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Last fetched</dt>
            <dd className="mt-1 text-sm">
              {source.lastFetchedAt === null
                ? "Not fetched"
                : new Date(source.lastFetchedAt).toLocaleString()}
            </dd>
          </div>
        </dl>
      </Card>
    </>
  );
};
