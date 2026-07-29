"use client";

import type { CompanyResponse, PageMeta } from "@outreach-iq/shared-types";
import { ArrowRight, FlaskConical, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingRows } from "@/components/ui/feedback";
import { leadsApi } from "@/lib/leads-api";
import { researchApi, type ResearchJobView } from "@/lib/research-api";

const formatDate = (value: string): string =>
  new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

export const ResearchDashboard = (): React.JSX.Element => {
  const [jobs, setJobs] = useState<readonly ResearchJobView[]>([]);
  const [companies, setCompanies] = useState<readonly CompanyResponse[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [page, setPage] = useState(1);
  const [companyId, setCompanyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [jobPage, companyPage] = await Promise.all([
        researchApi.listJobs(page),
        leadsApi.listCompanies({ page: 1 }),
      ]);
      setJobs(jobPage.items);
      setMeta(jobPage.meta);
      setCompanies(companyPage.items);
      if (companyPage.items[0] !== undefined) {
        setCompanyId((current) => current || companyPage.items[0]?.id || "");
      }
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Could not load research.",
      );
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const createJob = async (): Promise<void> => {
    if (companyId.length === 0) return;
    setCreating(true);
    setError(null);
    try {
      await researchApi.createJob(companyId, 8);
      await load();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Could not start research.",
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
      <PageHeader
        actions={
          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              aria-label="Company to research"
              className="border-input bg-background h-10 min-w-56 rounded-md border px-3 text-sm"
              onChange={(event) => setCompanyId(event.target.value)}
              value={companyId}
            >
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
            <Button
              disabled={creating || companyId.length === 0}
              onClick={() => void createJob()}
            >
              <Plus />
              {creating ? "Researching…" : "Start research"}
            </Button>
          </div>
        }
        description="Collect public company evidence through an HTTP-first, provenance-preserving pipeline."
        eyebrow="Evidence collection"
        title="Research dashboard"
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
            description="Choose a company with a public website to create its first evidence-backed profile."
            title="No research jobs yet"
          />
        ) : (
          <div className="divide-y">
            {jobs.map((job) => (
              <Link
                className="hover:bg-muted/50 grid gap-3 p-5 transition md:grid-cols-[minmax(0,2fr)_1fr_1fr_auto] md:items-center"
                href={`/research/jobs/${job.id}`}
                key={job.id}
              >
                <div className="flex items-center gap-3">
                  <span className="bg-primary/10 text-primary grid size-10 place-items-center rounded-lg">
                    <FlaskConical className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {job.rootUrl}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {formatDate(job.createdAt)}
                    </p>
                  </div>
                </div>
                <Badge className="w-fit">
                  {job.status.replaceAll("_", " ")}
                </Badge>
                <p className="text-muted-foreground text-sm">
                  {job.snapshotsCreated} snapshots · {job.factsCreated} facts
                </p>
                <ArrowRight className="text-muted-foreground size-4" />
              </Link>
            ))}
          </div>
        )}
        {meta !== null && meta.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t p-4">
            <Button
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              variant="outline"
            >
              Previous
            </Button>
            <span className="text-muted-foreground text-xs">
              Page {page} of {meta.totalPages}
            </span>
            <Button
              disabled={page >= meta.totalPages}
              onClick={() => setPage(page + 1)}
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
