"use client";

import type {
  CompanyResponse,
  ContactResponse,
} from "@outreach-iq/shared-types";
import {
  ArrowLeft,
  Building2,
  ContactRound,
  ExternalLink,
  Mail,
  Phone,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingRows } from "@/components/ui/feedback";
import { leadsApi } from "@/lib/leads-api";

const Detail = ({
  label,
  value,
}: {
  readonly label: string;
  readonly value: React.ReactNode;
}) => (
  <div>
    <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
      {label}
    </dt>
    <dd className="mt-1.5 text-sm">{value ?? "—"}</dd>
  </div>
);

export const LeadDetail = ({
  id,
  mode,
}: {
  readonly id: string;
  readonly mode: "company" | "contact";
}): React.JSX.Element => {
  const [lead, setLead] = useState<CompanyResponse | ContactResponse | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load =
      mode === "company" ? leadsApi.getCompany(id) : leadsApi.getContact(id);
    void load.then(setLead).catch((reason: unknown) => {
      setError(
        reason instanceof Error ? reason.message : "Could not load this lead.",
      );
    });
  }, [id, mode]);

  if (error !== null) return <ErrorState message={error} />;
  if (lead === null)
    return (
      <Card>
        <LoadingRows />
      </Card>
    );

  const company = mode === "company" ? (lead as CompanyResponse) : null;
  const contact = mode === "contact" ? (lead as ContactResponse) : null;
  const title = company?.name ?? contact?.fullName ?? "";
  const Icon = mode === "company" ? Building2 : ContactRound;
  return (
    <>
      <Link
        className="text-muted-foreground hover:text-foreground mb-5 inline-flex items-center gap-2 text-sm"
        href={mode === "company" ? "/companies" : "/contacts"}
      >
        <ArrowLeft className="size-4" />
        Back to {mode === "company" ? "companies" : "contacts"}
      </Link>
      <PageHeader
        description={
          company?.description ??
          contact?.jobTitle ??
          "Lead profile and activity context."
        }
        eyebrow={mode}
        title={title}
      />
      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <Card className="p-5 sm:p-6">
          <div className="flex items-center gap-3 border-b pb-5">
            <span className="bg-primary/10 text-primary grid size-11 place-items-center rounded-xl">
              <Icon className="size-5" />
            </span>
            <div>
              <h2 className="font-semibold">Profile</h2>
              <p className="text-muted-foreground text-xs">
                Tenant-scoped record · version {lead.version}
              </p>
            </div>
          </div>
          {company !== null ? (
            <dl className="grid gap-6 pt-6 sm:grid-cols-2">
              <Detail label="Legal name" value={company.legalName} />
              <Detail label="Industry" value={company.industry} />
              <Detail label="Domain" value={company.domain} />
              <Detail
                label="Website"
                value={
                  company.website === null ? null : (
                    <a
                      className="text-primary inline-flex items-center gap-1"
                      href={company.website}
                      rel="noreferrer"
                      target="_blank"
                    >
                      {company.website}
                      <ExternalLink className="size-3" />
                    </a>
                  )
                }
              />
              <Detail label="Company size" value={company.companySize} />
              <Detail
                label="Employees"
                value={company.employeeCount?.toLocaleString()}
              />
              <Detail label="Headquarters" value={company.headquarters} />
              <Detail
                label="Location"
                value={
                  [company.city, company.country].filter(Boolean).join(", ") ||
                  null
                }
              />
            </dl>
          ) : contact === null ? null : (
            <dl className="grid gap-6 pt-6 sm:grid-cols-2">
              <Detail
                label="Email"
                value={
                  contact.email === null ? null : (
                    <a
                      className="text-primary inline-flex items-center gap-1"
                      href={`mailto:${contact.email}`}
                    >
                      <Mail className="size-3" />
                      {contact.email}
                    </a>
                  )
                }
              />
              <Detail
                label="Phone"
                value={
                  contact.phone === null ? null : (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="size-3" />
                      {contact.phone}
                    </span>
                  )
                }
              />
              <Detail label="Job title" value={contact.jobTitle} />
              <Detail
                label="Status"
                value={<Badge>{contact.status.replaceAll("_", " ")}</Badge>}
              />
              <Detail label="Timezone" value={contact.timezone} />
              <Detail label="Language" value={contact.language} />
              <Detail
                label="Source"
                value={contact.source.replaceAll("_", " ")}
              />
              <Detail label="LinkedIn" value={contact.linkedinUrl} />
            </dl>
          )}
        </Card>
        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="font-semibold">Data quality</h2>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Source</span>
                <Badge>{lead.source.replaceAll("_", " ")}</Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Updated</span>
                <span>{new Date(lead.updatedAt).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Soft deleted</span>
                <span>{lead.deletedAt === null ? "No" : "Yes"}</span>
              </div>
            </div>
          </Card>
          <Card className="p-5">
            <h2 className="font-semibold">Notes</h2>
            <p className="text-muted-foreground mt-2 text-sm leading-6">
              {contact?.notes ?? "No notes have been added yet."}
            </p>
          </Card>
        </div>
      </div>
    </>
  );
};
