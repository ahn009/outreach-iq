"use client";

import { FileCheck2, MailPlus, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingRows } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { emailDraftsApi, type EmailDraftView } from "@/lib/email-drafts-api";

const formatDate = (value: string): string =>
  new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

export const EmailDraftQueue = (): React.JSX.Element => {
  const [drafts, setDrafts] = useState<readonly EmailDraftView[]>([]);
  const [strategyArtifactId, setStrategyArtifactId] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      setDrafts((await emailDraftsApi.list()).items);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Could not load drafts.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const generate = async (): Promise<void> => {
    setGenerating(true);
    setError(null);
    try {
      await emailDraftsApi.generate(strategyArtifactId.trim());
      setStrategyArtifactId("");
      await load();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Draft generation failed.",
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <>
      <PageHeader
        description="Generate, inspect, and approve immutable outreach draft versions. Sending is intentionally unavailable."
        eyebrow="Email intelligence"
        title="Draft queue"
      />
      <Card className="mb-6 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label
              className="text-sm font-medium"
              htmlFor="strategy-artifact-id"
            >
              Approved strategy artifact ID
            </label>
            <p className="text-muted-foreground mt-1 text-xs">
              The API resolves the company, contact, evidence, and approved
              artifact graph. Prompt text cannot be supplied here.
            </p>
            <Input
              className="mt-3 font-mono"
              id="strategy-artifact-id"
              onChange={(event) => setStrategyArtifactId(event.target.value)}
              placeholder="00000000-0000-4000-8000-000000000000"
              value={strategyArtifactId}
            />
          </div>
          <Button
            disabled={generating || strategyArtifactId.trim().length === 0}
            onClick={() => void generate()}
          >
            <MailPlus className="size-4" />
            {generating ? "Generating…" : "Generate draft"}
          </Button>
        </div>
      </Card>
      {error === null ? null : (
        <div className="mb-5">
          <ErrorState message={error} />
        </div>
      )}
      {loading ? (
        <Card>
          <LoadingRows />
        </Card>
      ) : drafts.length === 0 ? (
        <Card>
          <EmptyState
            description="Approve a Phase 8 outreach strategy, then generate the first evidence-backed draft."
            title="No email drafts yet"
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {drafts.map((draft) => (
            <Link href={`/email-drafts/${draft.id}`} key={draft.id}>
              <Card className="hover:border-primary/40 mb-3 flex flex-col gap-4 p-5 transition sm:flex-row sm:items-center">
                <div className="bg-primary/10 text-primary grid size-10 place-items-center rounded-xl">
                  <FileCheck2 className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">
                      Draft {draft.id.slice(0, 8)}
                    </p>
                    <Badge>{draft.status.replaceAll("_", " ")}</Badge>
                    <Badge className="border bg-transparent">
                      Version {draft.currentVersionNumber}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground mt-2 truncate font-mono text-xs">
                    Contact {draft.contactId}
                  </p>
                </div>
                <div className="text-muted-foreground flex items-center gap-2 text-xs">
                  <RefreshCw className="size-4" />
                  {formatDate(draft.updatedAt)}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
};
