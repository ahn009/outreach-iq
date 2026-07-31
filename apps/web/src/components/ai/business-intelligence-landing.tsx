"use client";

import { BrainCircuit, Building2, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingRows } from "@/components/ui/feedback";
import { leadsApi } from "@/lib/leads-api";
import type { CompanyResponse } from "@outreach-iq/shared-types";

export const BusinessIntelligenceLanding = (): React.JSX.Element => {
  const [companies, setCompanies] = useState<readonly CompanyResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      setCompanies((await leadsApi.listCompanies({ page: 1 })).items);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not load tenant companies.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  return (
    <>
      <PageHeader
        description="Inspect append-only, evidence-backed outputs from the strategy agent suite. Agent execution remains in the protected operations API."
        eyebrow="Business intelligence"
        title="Company intelligence"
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
      ) : companies.length === 0 ? (
        <Card>
          <EmptyState
            description="Add a company and collect research evidence before running an intelligence agent."
            title="No companies available"
          />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {companies.map((company) => (
            <Link
              className="group"
              href={`/ai/intelligence/${company.id}/company-profile`}
              key={company.id}
            >
              <Card className="hover:border-primary/40 flex h-full items-center gap-4 p-5 transition">
                <span className="bg-primary/10 text-primary grid size-11 shrink-0 place-items-center rounded-xl">
                  <Building2 className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-semibold">{company.name}</h2>
                  <p className="text-muted-foreground mt-1 truncate text-sm">
                    {company.industry ?? company.domain ?? "Company record"}
                  </p>
                </div>
                <span className="text-muted-foreground flex items-center gap-2 text-xs">
                  <BrainCircuit className="size-4" />
                  Open
                  <ChevronRight className="size-4 transition group-hover:translate-x-0.5" />
                </span>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
};
