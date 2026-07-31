"use client";

import {
  Archive,
  CheckCircle2,
  Clock3,
  Coins,
  GitCompare,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingRows } from "@/components/ui/feedback";
import {
  emailDraftsApi,
  type EmailDraftDetailView,
  type EmailDraftVersionView,
} from "@/lib/email-drafts-api";

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const formatDate = (value: string): string =>
  new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

const StructuredOutput = ({ value }: { readonly value: unknown }) => {
  if (Array.isArray(value)) {
    const items: readonly unknown[] = value;
    return (
      <div className="space-y-3">
        {items.map((item, index) => (
          <Card className="p-3" key={index}>
            <StructuredOutput value={item} />
          </Card>
        ))}
      </div>
    );
  }
  if (isRecord(value)) {
    return (
      <dl className="grid gap-3">
        {Object.entries(value).map(([key, nested]) => (
          <div key={key}>
            <dt className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              {key.replaceAll(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ")}
            </dt>
            <dd className="mt-1">
              <StructuredOutput value={nested} />
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  return <span className="text-sm leading-6">{formatPrimitive(value)}</span>;
};

const formatPrimitive = (value: unknown): string => {
  if (value === null || value === undefined) return "Not provided";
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
};

const Metric = ({
  icon: Icon,
  label,
  value,
}: {
  readonly icon: typeof Clock3;
  readonly label: string;
  readonly value: string;
}) => (
  <Card className="p-4">
    <div className="text-muted-foreground flex items-center gap-2 text-xs">
      <Icon className="size-4" />
      {label}
    </div>
    <p className="mt-2 text-sm font-semibold">{value}</p>
  </Card>
);

export const EmailDraftDetail = ({
  draftId,
}: {
  readonly draftId: string;
}): React.JSX.Element => {
  const [draft, setDraft] = useState<EmailDraftDetailView | null>(null);
  const [selectedVersion, setSelectedVersion] =
    useState<EmailDraftVersionView | null>(null);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const next = await emailDraftsApi.get(draftId);
      setDraft(next);
      setSelectedVersion(next.currentVersion);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Could not load the draft.",
      );
    } finally {
      setLoading(false);
    }
  }, [draftId]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const artifactByRole = useMemo(
    () =>
      new Map(
        (selectedVersion?.artifacts ?? []).map(({ artifact, role }) => [
          role,
          artifact,
        ]),
      ),
    [selectedVersion],
  );

  const runTransition = async (
    action: "approve" | "archive" | "reject" | "review",
  ): Promise<void> => {
    if (draft === null) return;
    setWorking(true);
    setError(null);
    try {
      await emailDraftsApi.transition(
        draft.id,
        action,
        draft.version,
        notes.trim() === "" ? null : notes.trim(),
      );
      setNotes("");
      await load();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "The action failed.");
    } finally {
      setWorking(false);
    }
  };

  const regenerate = async (): Promise<void> => {
    if (draft === null) return;
    setWorking(true);
    setError(null);
    try {
      await emailDraftsApi.regenerate(draft.id, draft.version);
      await load();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Regeneration failed.",
      );
    } finally {
      setWorking(false);
    }
  };

  const chooseVersion = async (versionNumber: number): Promise<void> => {
    setWorking(true);
    setError(null);
    try {
      setSelectedVersion(
        await emailDraftsApi.getVersion(draftId, versionNumber),
      );
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Could not load version.",
      );
    } finally {
      setWorking(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <LoadingRows />
      </Card>
    );
  }
  if (error !== null && draft === null) return <ErrorState message={error} />;
  if (draft === null) return <ErrorState message="Draft not found." />;

  return (
    <>
      <PageHeader
        description="Review generated content, supporting evidence, immutable versions, quality gates, and lifecycle history."
        eyebrow={`Contact ${draft.contactId.slice(0, 8)}`}
        title={`Email draft ${draft.id.slice(0, 8)}`}
      />
      {error === null ? null : (
        <div className="mb-5">
          <ErrorState message={error} />
        </div>
      )}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Badge>{draft.status.replaceAll("_", " ")}</Badge>
        <Badge className="border bg-transparent">
          Current version {draft.currentVersionNumber}
        </Badge>
        <span className="text-muted-foreground ml-auto text-xs">
          Updated {formatDate(draft.updatedAt)}
        </span>
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          icon={Coins}
          label="Estimated cost"
          value={`$${(selectedVersion?.estimatedCost ?? 0).toFixed(4)}`}
        />
        <Metric
          icon={Clock3}
          label="Total latency"
          value={`${(selectedVersion?.totalLatencyMs ?? 0).toLocaleString()} ms`}
        />
        <Metric
          icon={ShieldCheck}
          label="Evidence references"
          value={String(selectedVersion?.evidenceIds.length ?? 0)}
        />
        <Metric
          icon={GitCompare}
          label="Token usage"
          value={(selectedVersion?.totalTokens ?? 0).toLocaleString()}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          {(
            [
              ["subject", "Subject comparison"],
              ["opening", "Opening comparison"],
              ["email", "Email preview"],
              ["cta", "CTA comparison"],
              ["verification", "Fact verification"],
              ["deliverability", "Spam & deliverability"],
              ["quality", "Quality review"],
              ["plan", "Canonical email plan"],
            ] as const
          ).map(([role, title]) => {
            const artifact = artifactByRole.get(role);
            return (
              <Card className="p-5" key={role}>
                <div className="mb-4 flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold">{title}</h2>
                  {artifact === null || artifact === undefined ? null : (
                    <>
                      <Badge className="ml-auto border bg-transparent">
                        {artifact.agentName} v{artifact.agentVersion}
                      </Badge>
                      <Badge className="border bg-transparent">
                        prompt {artifact.promptVersionId.slice(0, 8)}
                      </Badge>
                    </>
                  )}
                </div>
                {artifact === null || artifact === undefined ? (
                  <p className="text-muted-foreground text-sm">
                    Artifact unavailable.
                  </p>
                ) : (
                  <StructuredOutput value={artifact.output} />
                )}
              </Card>
            );
          })}

          <Card className="p-5">
            <h2 className="font-semibold">Evidence inspector</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {(selectedVersion?.evidenceIds ?? []).map((evidenceId) => (
                <Link
                  className="text-primary hover:bg-primary/5 rounded-md border px-2 py-1 font-mono text-xs"
                  href={`/research/evidence/${evidenceId}`}
                  key={evidenceId}
                >
                  {evidenceId.slice(0, 8)}
                </Link>
              ))}
            </div>
          </Card>
        </div>

        <aside className="space-y-6">
          <Card className="p-5">
            <h2 className="font-semibold">Approval workflow</h2>
            <label className="mt-4 block text-sm font-medium" htmlFor="notes">
              Reviewer notes
            </label>
            <textarea
              className="border-input bg-background focus:ring-ring mt-2 min-h-28 w-full rounded-md border px-3 py-2 text-sm outline-none focus:ring-2"
              id="notes"
              maxLength={4_000}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Optional rationale. Notes are audited and never sent to the model."
              value={notes}
            />
            <div className="mt-4 grid gap-2">
              {draft.status === "draft" || draft.status === "rejected" ? (
                <Button
                  disabled={working}
                  onClick={() => void runTransition("review")}
                >
                  <ShieldCheck className="size-4" />
                  Submit for review
                </Button>
              ) : null}
              {draft.status === "in_review" ? (
                <>
                  <Button
                    disabled={working}
                    onClick={() => void runTransition("approve")}
                  >
                    <CheckCircle2 className="size-4" />
                    Approve
                  </Button>
                  <Button
                    disabled={working}
                    onClick={() => void runTransition("reject")}
                    variant="outline"
                  >
                    <XCircle className="size-4" />
                    Reject
                  </Button>
                </>
              ) : null}
              {draft.status !== "approved" && draft.status !== "archived" ? (
                <Button
                  disabled={working}
                  onClick={() => void regenerate()}
                  variant="outline"
                >
                  <RotateCcw className="size-4" />
                  Regenerate new version
                </Button>
              ) : null}
              {draft.status !== "archived" ? (
                <Button
                  disabled={working}
                  onClick={() => void runTransition("archive")}
                  variant="ghost"
                >
                  <Archive className="size-4" />
                  Archive
                </Button>
              ) : null}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-semibold">Version history</h2>
            <div className="mt-4 space-y-2">
              {draft.versions.map((version) => (
                <button
                  className="hover:bg-muted flex w-full items-center justify-between rounded-lg border p-3 text-left text-sm"
                  disabled={working}
                  key={version.id}
                  onClick={() => void chooseVersion(version.versionNumber)}
                >
                  <span>Version {version.versionNumber}</span>
                  <span className="text-muted-foreground text-xs">
                    {formatDate(version.createdAt)}
                  </span>
                </button>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-semibold">Lifecycle timeline</h2>
            <ol className="mt-4 space-y-4">
              {draft.lifecycle.map((event) => (
                <li className="border-l pl-4" key={event.id}>
                  <p className="text-sm font-medium">
                    {event.action.replaceAll("_", " ")}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {formatDate(event.createdAt)}
                  </p>
                  {event.notes === null ? null : (
                    <p className="mt-2 text-sm leading-6">{event.notes}</p>
                  )}
                </li>
              ))}
            </ol>
          </Card>
        </aside>
      </div>
    </>
  );
};
