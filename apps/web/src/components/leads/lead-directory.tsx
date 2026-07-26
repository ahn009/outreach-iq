"use client";

import type {
  CompanyResponse,
  ContactResponse,
  PageMeta,
} from "@outreach-iq/shared-types";
import { Building2, ContactRound, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingRows } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { leadsApi } from "@/lib/leads-api";
import { getFormText } from "@/lib/form-data";

type DirectoryMode = "companies" | "contacts";

const formatDate = (value: string): string =>
  new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(
    new Date(value),
  );

export const LeadDirectory = ({
  mode,
}: {
  readonly mode: DirectoryMode;
}): React.JSX.Element => {
  const [items, setItems] = useState<
    readonly CompanyResponse[] | readonly ContactResponse[]
  >([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result =
        mode === "companies"
          ? await leadsApi.listCompanies({ page, search })
          : await leadsApi.listContacts({ page, search });
      setItems(result.items);
      setMeta(result.meta);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Could not load leads.",
      );
    } finally {
      setLoading(false);
    }
  }, [mode, page, search]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 250);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const submit = async (form: FormData): Promise<void> => {
    setError(null);
    try {
      if (mode === "companies") {
        await leadsApi.createCompany({
          country: getFormText(form, "country").trim() || null,
          domain: getFormText(form, "domain").trim() || null,
          industry: getFormText(form, "industry").trim() || null,
          name: getFormText(form, "name"),
        });
      } else {
        await leadsApi.createContact({
          email: getFormText(form, "email").trim() || null,
          firstName: getFormText(form, "firstName"),
          jobTitle: getFormText(form, "jobTitle").trim() || null,
          lastName: getFormText(form, "lastName").trim() || null,
        });
      }
      setCreating(false);
      await load();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Could not create lead.",
      );
    }
  };

  const isCompanies = mode === "companies";
  return (
    <>
      <PageHeader
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus />
            Add {isCompanies ? "company" : "contact"}
          </Button>
        }
        description={
          isCompanies
            ? "Organize accounts, ownership details, firmographics, and the contacts connected to them."
            : "Maintain a clean, validated directory of the people your outreach will serve."
        }
        eyebrow="Lead management"
        title={isCompanies ? "Companies" : "Contacts"}
      />

      {creating ? (
        <Card className="mb-6 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">
              New {isCompanies ? "company" : "contact"}
            </h2>
            <Button
              aria-label="Close form"
              onClick={() => setCreating(false)}
              size="icon"
              variant="ghost"
            >
              <X />
            </Button>
          </div>
          <form
            action={submit}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            {isCompanies ? (
              <>
                <Input name="name" placeholder="Company name" required />
                <Input name="domain" placeholder="example.com" />
                <Input name="industry" placeholder="Industry" />
                <Input
                  maxLength={2}
                  name="country"
                  placeholder="Country (AE)"
                />
              </>
            ) : (
              <>
                <Input name="firstName" placeholder="First name" required />
                <Input name="lastName" placeholder="Last name" />
                <Input
                  name="email"
                  placeholder="name@example.com"
                  type="email"
                />
                <Input name="jobTitle" placeholder="Job title" />
              </>
            )}
            <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
              <Button type="submit">Save</Button>
              <Button
                onClick={() => setCreating(false)}
                type="button"
                variant="outline"
              >
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center">
          <div className="relative max-w-md flex-1">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              className="pl-9"
              onChange={(event) => {
                setPage(1);
                setSearch(event.target.value);
              }}
              placeholder={`Search ${mode}...`}
              value={search}
            />
          </div>
          <p className="text-muted-foreground text-xs">
            {meta === null ? "—" : `${meta.total.toLocaleString()} records`}
          </p>
        </div>
        {error === null ? null : (
          <div className="p-4">
            <ErrorState message={error} />
          </div>
        )}
        {loading ? (
          <LoadingRows />
        ) : items.length === 0 ? (
          <EmptyState
            description={
              search.length > 0
                ? "Try a broader search or clear the current filters."
                : `Add your first ${isCompanies ? "company" : "contact"} or import a spreadsheet.`
            }
            title={search.length > 0 ? "No matching leads" : `No ${mode} yet`}
          />
        ) : (
          <div className="divide-y">
            {isCompanies
              ? (items as readonly CompanyResponse[]).map((company) => (
                  <Link
                    className="hover:bg-muted/50 grid gap-3 p-4 transition sm:grid-cols-[minmax(0,2fr)_1fr_1fr_auto] sm:items-center"
                    href={`/companies/${company.id}`}
                    key={company.id}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-lg">
                        <Building2 className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {company.name}
                        </p>
                        <p className="text-muted-foreground truncate text-xs">
                          {company.domain ?? "No domain"}
                        </p>
                      </div>
                    </div>
                    <span className="text-muted-foreground text-sm">
                      {company.industry ?? "—"}
                    </span>
                    <span className="text-muted-foreground text-sm">
                      {company.city ?? company.country ?? "—"}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {formatDate(company.updatedAt)}
                    </span>
                  </Link>
                ))
              : (items as readonly ContactResponse[]).map((contact) => (
                  <Link
                    className="hover:bg-muted/50 grid gap-3 p-4 transition sm:grid-cols-[minmax(0,2fr)_1fr_1fr_auto] sm:items-center"
                    href={`/contacts/${contact.id}`}
                    key={contact.id}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-lg">
                        <ContactRound className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {contact.fullName}
                        </p>
                        <p className="text-muted-foreground truncate text-xs">
                          {contact.email ?? "No email"}
                        </p>
                      </div>
                    </div>
                    <span className="text-muted-foreground text-sm">
                      {contact.jobTitle ?? "—"}
                    </span>
                    <Badge className="w-fit">
                      {contact.status.replaceAll("_", " ")}
                    </Badge>
                    <span className="text-muted-foreground text-xs">
                      {formatDate(contact.updatedAt)}
                    </span>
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
