"use client";

import type {
  ImportJobResponse,
  ImportRowResponse,
} from "@outreach-iq/shared-types";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  FileWarning,
  Play,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingRows } from "@/components/ui/feedback";
import { leadsApi } from "@/lib/leads-api";

export const ImportReport = ({
  id,
}: {
  readonly id: string;
}): React.JSX.Element => {
  const [job, setJob] = useState<ImportJobResponse | null>(null);
  const [rows, setRows] = useState<readonly ImportRowResponse[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [jobResult, rowsResult] = await Promise.all([
        leadsApi.getImport(id),
        leadsApi.listImportRows(id),
      ]);
      setJob(jobResult);
      setRows(rowsResult.items);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not load import report.",
      );
    }
  }, [id]);
  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const commit = async () => {
    setCommitting(true);
    try {
      await leadsApi.commitImport(id);
      await load();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not commit this import.",
      );
    } finally {
      setCommitting(false);
    }
  };

  if (error !== null) return <ErrorState message={error} />;
  if (job === null)
    return (
      <Card>
        <LoadingRows />
      </Card>
    );
  const valid = job.totalRows - job.rowsFailed - job.duplicateCount;
  return (
    <>
      <Link
        className="text-muted-foreground hover:text-foreground mb-5 inline-flex items-center gap-2 text-sm"
        href="/imports"
      >
        <ArrowLeft className="size-4" />
        Back to import history
      </Link>
      <PageHeader
        actions={
          job.status === "preview_ready" ? (
            <Button
              disabled={committing || valid === 0}
              onClick={() => void commit()}
            >
              <Play />
              {committing ? "Importing…" : `Import ${valid} valid rows`}
            </Button>
          ) : undefined
        }
        description="Nothing is merged automatically. Duplicate candidates remain excluded until you review them."
        eyebrow="Validation report"
        title={job.sourceName}
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            icon: CheckCircle2,
            label: "Valid",
            tone: "text-emerald-700",
            value: valid,
          },
          {
            icon: AlertTriangle,
            label: "Duplicates",
            tone: "text-amber-700",
            value: job.duplicateCount,
          },
          {
            icon: FileWarning,
            label: "Invalid",
            tone: "text-red-700",
            value: job.rowsFailed,
          },
          {
            icon: Copy,
            label: "Imported",
            tone: "text-blue-700",
            value: job.rowsImported,
          },
        ].map(({ icon: Icon, label, tone, value }) => (
          <Card className="p-4" key={label}>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground text-xs font-medium uppercase">
                {label}
              </span>
              <Icon className={`size-4 ${tone}`} />
            </div>
            <p className="mt-3 text-2xl font-semibold">
              {value.toLocaleString()}
            </p>
          </Card>
        ))}
      </div>
      <Card className="overflow-hidden">
        <div className="border-b p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Row preview</h2>
              <p className="text-muted-foreground mt-1 text-xs">
                First {rows.length} rows · source row numbers preserved
              </p>
            </div>
            <Badge>{job.status.replaceAll("_", " ")}</Badge>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-muted/60 text-muted-foreground text-xs">
              <tr>
                <th className="px-4 py-3 font-medium">Row</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Normalized lead</th>
                <th className="px-4 py-3 font-medium">Evidence / validation</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3 font-medium">{row.rowNumber}</td>
                  <td className="px-4 py-3">
                    <Badge
                      className={
                        row.status === "valid" || row.status === "imported"
                          ? "bg-emerald-100 text-emerald-800"
                          : row.status === "duplicate"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-800"
                      }
                    >
                      {row.status}
                    </Badge>
                  </td>
                  <td className="max-w-sm px-4 py-3">
                    <pre className="text-muted-foreground max-h-24 overflow-auto text-xs whitespace-pre-wrap">
                      {JSON.stringify(row.normalizedData, null, 2)}
                    </pre>
                  </td>
                  <td className="max-w-sm px-4 py-3 text-xs">
                    {row.validationErrors.length > 0 ? (
                      row.validationErrors.map((issue) => (
                        <p
                          className="text-red-700"
                          key={`${issue.code}-${issue.field}`}
                        >
                          {issue.field === null ? "" : `${issue.field}: `}
                          {issue.message}
                        </p>
                      ))
                    ) : row.duplicateMatches.length > 0 ? (
                      <span className="text-amber-700">
                        {row.duplicateMatches.length} evidence-based match
                        recommendation(s)
                      </span>
                    ) : (
                      <span className="text-emerald-700">Ready to import</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
};
