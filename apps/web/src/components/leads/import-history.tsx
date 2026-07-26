"use client";

import type { ImportJobResponse, PageMeta } from "@outreach-iq/shared-types";
import { FileSpreadsheet, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingRows } from "@/components/ui/feedback";
import { leadsApi } from "@/lib/leads-api";

const statusClass: Readonly<Record<ImportJobResponse["status"], string>> = {
  cancelled: "bg-slate-100 text-slate-700",
  completed: "bg-emerald-100 text-emerald-800",
  completed_with_errors: "bg-amber-100 text-amber-800",
  failed: "bg-red-100 text-red-800",
  importing: "bg-blue-100 text-blue-800",
  pending: "bg-slate-100 text-slate-700",
  preview_ready: "bg-violet-100 text-violet-800",
};

export const ImportHistory = (): React.JSX.Element => {
  const [jobs, setJobs] = useState<readonly ImportJobResponse[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void leadsApi
      .listImports(page)
      .then((result) => {
        setJobs(result.items);
        setMeta(result.meta);
      })
      .catch((reason: unknown) =>
        setError(
          reason instanceof Error ? reason.message : "Could not load imports.",
        ),
      )
      .finally(() => setLoading(false));
  }, [page]);

  return (
    <>
      <PageHeader
        actions={
          <Button asChild>
            <Link href="/imports/new">
              <Plus />
              New import
            </Link>
          </Button>
        }
        description="Review source files, validation outcomes, duplicates, and committed rows."
        eyebrow="Import pipeline"
        title="Import history"
      />
      {error === null ? null : (
        <div className="mb-5">
          <ErrorState message={error} />
        </div>
      )}
      <Card className="overflow-hidden">
        {loading ? (
          <LoadingRows />
        ) : jobs.length === 0 ? (
          <EmptyState
            description="Upload a CSV, Excel workbook, or connect a Google Sheet to begin."
            title="No imports yet"
          />
        ) : (
          <div className="divide-y">
            {jobs.map((job) => (
              <Link
                className="hover:bg-muted/50 grid gap-3 p-4 transition sm:grid-cols-[minmax(0,2fr)_1fr_1fr_auto] sm:items-center"
                href={`/imports/${job.id}`}
                key={job.id}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="bg-primary/10 text-primary grid size-10 place-items-center rounded-lg">
                    <FileSpreadsheet className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {job.sourceName}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {job.sourceType.replaceAll("_", " ")} ·{" "}
                      {job.totalRows.toLocaleString()} rows
                    </p>
                  </div>
                </div>
                <Badge className={statusClass[job.status]}>
                  {job.status.replaceAll("_", " ")}
                </Badge>
                <div className="text-xs">
                  <p>{job.rowsImported} imported</p>
                  <p className="text-muted-foreground">
                    {job.rowsFailed} failed · {job.duplicateCount} duplicates
                  </p>
                </div>
                <span className="text-muted-foreground text-xs">
                  {new Date(job.createdAt).toLocaleDateString()}
                </span>
              </Link>
            ))}
          </div>
        )}
        {meta !== null && meta.totalPages > 1 ? (
          <div className="flex justify-between border-t p-4">
            <Button
              disabled={page === 1}
              onClick={() => {
                setLoading(true);
                setPage(page - 1);
              }}
              variant="outline"
            >
              Previous
            </Button>
            <span className="text-muted-foreground text-xs">
              Page {page} of {meta.totalPages}
            </span>
            <Button
              disabled={page === meta.totalPages}
              onClick={() => {
                setLoading(true);
                setPage(page + 1);
              }}
              variant="outline"
            >
              Next
            </Button>
          </div>
        ) : null}
      </Card>
    </>
  );
};
