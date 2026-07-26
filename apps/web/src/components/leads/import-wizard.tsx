"use client";

import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileSpreadsheet,
  UploadCloud,
} from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";

import { PageHeader } from "@/components/leads/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/feedback";
import { leadsApi } from "@/lib/leads-api";

const targets = [
  ["", "Do not import"],
  ["company.name", "Company · Name"],
  ["company.legalName", "Company · Legal name"],
  ["company.domain", "Company · Domain"],
  ["company.website", "Company · Website"],
  ["company.industry", "Company · Industry"],
  ["company.companySize", "Company · Company size"],
  ["company.employeeCount", "Company · Employee count"],
  ["company.headquarters", "Company · Headquarters"],
  ["company.country", "Company · Country"],
  ["company.city", "Company · City"],
  ["company.phone", "Company · Phone"],
  ["company.linkedinUrl", "Company · LinkedIn"],
  ["contact.firstName", "Contact · First name"],
  ["contact.lastName", "Contact · Last name"],
  ["contact.email", "Contact · Email"],
  ["contact.jobTitle", "Contact · Job title"],
  ["contact.phone", "Contact · Phone"],
  ["contact.linkedinUrl", "Contact · LinkedIn"],
  ["contact.timezone", "Contact · Timezone"],
  ["contact.language", "Contact · Language"],
  ["contact.status", "Contact · Status"],
] as const;

const suggestedTarget = (header: string): string => {
  const value = header.toLocaleLowerCase("en").replaceAll(/[^a-z0-9]/g, "");
  const suggestions: Readonly<Record<string, string>> = {
    businessname: "company.name",
    company: "company.name",
    companyname: "company.name",
    country: "company.country",
    domain: "company.domain",
    email: "contact.email",
    firstname: "contact.firstName",
    industry: "company.industry",
    jobtitle: "contact.jobTitle",
    lastname: "contact.lastName",
    linkedin: "contact.linkedinUrl",
    owneremail: "contact.email",
    phone: "contact.phone",
    website: "company.website",
  };
  return suggestions[value] ?? "";
};

export const ImportWizard = (): React.JSX.Element => {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [sourceType, setSourceType] = useState<"csv" | "xlsx">("csv");
  const [headers, setHeaders] = useState<readonly string[]>([]);
  const [mapping, setMapping] = useState<Readonly<Record<string, string>>>({});
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inspect = async () => {
    if (file === null) return;
    setBusy(true);
    setError(null);
    try {
      const result = await leadsApi.inspectImport(sourceType, file);
      setHeaders(result.headers);
      const suggestedMapping: Record<string, string> = {};
      for (const header of result.headers) {
        const target = suggestedTarget(header);
        if (target !== "") suggestedMapping[header] = target;
      }
      setMapping(suggestedMapping);
      setStep(2);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not inspect this file.",
      );
    } finally {
      setBusy(false);
    }
  };

  const upload = async () => {
    if (file === null) return;
    setBusy(true);
    setError(null);
    try {
      const job = await leadsApi.uploadImport(sourceType, file, mapping);
      setStep(3);
      router.push(`/imports/${job.id}/preview`);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not create the import preview.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        description="Upload, map, validate, and review every row before data enters your directory."
        eyebrow="Import pipeline"
        title="Import leads"
      />
      <div className="mb-6 grid grid-cols-3 gap-2">
        {["Upload", "Map columns", "Review"].map((label, index) => {
          const number = index + 1;
          return (
            <div className="flex items-center gap-2" key={label}>
              <span
                className={`grid size-7 place-items-center rounded-full text-xs font-semibold ${number <= step ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                {number < step ? <Check className="size-3" /> : number}
              </span>
              <span className="hidden text-sm font-medium sm:inline">
                {label}
              </span>
              {number < 3 ? <span className="bg-border h-px flex-1" /> : null}
            </div>
          );
        })}
      </div>
      {error === null ? null : (
        <div className="mb-5">
          <ErrorState message={error} />
        </div>
      )}
      {step === 1 ? (
        <Card className="p-5 sm:p-8">
          <div className="border-border grid min-h-72 place-items-center rounded-xl border-2 border-dashed p-6 text-center">
            <div>
              <span className="bg-primary/10 text-primary mx-auto grid size-14 place-items-center rounded-2xl">
                <UploadCloud className="size-6" />
              </span>
              <h2 className="mt-5 font-semibold">Choose a CSV or XLSX file</h2>
              <p className="text-muted-foreground mt-2 text-sm">
                UTF-8 CSV and Excel workbooks up to 10 MB are accepted.
              </p>
              <label className="bg-primary text-primary-foreground mt-5 inline-flex h-10 cursor-pointer items-center rounded-lg px-4 text-sm font-medium">
                Browse file
                <input
                  accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="sr-only"
                  onChange={(event) => {
                    const selected = event.target.files?.[0] ?? null;
                    setFile(selected);
                    setSourceType(
                      selected?.name.toLocaleLowerCase("en").endsWith(".xlsx")
                        ? "xlsx"
                        : "csv",
                    );
                  }}
                  type="file"
                />
              </label>
              {file === null ? null : (
                <p className="mt-4 text-sm font-medium">
                  <FileSpreadsheet className="mr-2 inline size-4" />
                  {file.name}
                </p>
              )}
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <Button
              disabled={file === null || busy}
              onClick={() => void inspect()}
            >
              {busy ? "Reading…" : "Continue"}
              <ArrowRight />
            </Button>
          </div>
        </Card>
      ) : null}
      {step === 2 ? (
        <Card className="overflow-hidden">
          <div className="border-b p-5">
            <h2 className="font-semibold">Map source columns</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Each destination can be selected once. Unmapped data is ignored.
            </p>
          </div>
          <div className="divide-y">
            {headers.map((header) => (
              <div
                className="grid gap-2 p-4 sm:grid-cols-[1fr_auto_1fr] sm:items-center"
                key={header}
              >
                <div>
                  <p className="text-sm font-medium">{header}</p>
                  <p className="text-muted-foreground text-xs">Source column</p>
                </div>
                <ArrowRight className="text-muted-foreground hidden size-4 sm:block" />
                <select
                  className="bg-card h-10 rounded-lg border px-3 text-sm"
                  onChange={(event) => {
                    const value = event.target.value;
                    setMapping((current) => {
                      const next = { ...current };
                      if (value.length === 0) delete next[header];
                      else next[header] = value;
                      return next;
                    });
                  }}
                  value={mapping[header] ?? ""}
                >
                  {targets.map(([value, label]) => (
                    <option
                      disabled={
                        value !== "" &&
                        Object.entries(mapping).some(
                          ([mappedHeader, mappedTarget]) =>
                            mappedHeader !== header && mappedTarget === value,
                        )
                      }
                      key={value}
                      value={value}
                    >
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="flex justify-between border-t p-4">
            <Button onClick={() => setStep(1)} variant="outline">
              <ArrowLeft />
              Back
            </Button>
            <Button
              disabled={Object.keys(mapping).length === 0 || busy}
              onClick={() => void upload()}
            >
              {busy ? "Validating…" : "Generate preview"}
              <ArrowRight />
            </Button>
          </div>
        </Card>
      ) : null}
      {step === 3 ? (
        <Card className="p-10 text-center">
          <p className="font-semibold">Preview ready</p>
          <p className="text-muted-foreground mt-2 text-sm">
            Opening validation results…
          </p>
        </Card>
      ) : null}
    </>
  );
};
