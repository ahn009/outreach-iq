"use client";

import type {
  CustomFieldResponse,
  LeadListResponse,
  TagResponse,
} from "@outreach-iq/shared-types";
import { ListFilter, Plus, Tags } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingRows } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { leadsApi } from "@/lib/leads-api";
import { getFormText } from "@/lib/form-data";

export const TaxonomyManager = ({
  mode,
}: {
  readonly mode: "lists" | "tags";
}): React.JSX.Element => {
  const [items, setItems] = useState<
    readonly LeadListResponse[] | readonly TagResponse[]
  >([]);
  const [error, setError] = useState<string | null>(null);
  const [customFields, setCustomFields] = useState<
    readonly CustomFieldResponse[]
  >([]);
  const [loading, setLoading] = useState(true);
  const isLists = mode === "lists";

  const load = useCallback(async () => {
    try {
      if (isLists) {
        setItems(await leadsApi.listLists());
      } else {
        const [tags, fields] = await Promise.all([
          leadsApi.listTags(),
          leadsApi.listCustomFields(),
        ]);
        setItems(tags);
        setCustomFields(fields);
      }
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not load workspace taxonomy.",
      );
    } finally {
      setLoading(false);
    }
  }, [isLists]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const submit = async (form: FormData) => {
    const name = getFormText(form, "name");
    try {
      if (isLists) {
        await leadsApi.createList(
          name,
          getFormText(form, "description").trim() || null,
        );
      } else {
        await leadsApi.createTag(
          name,
          getFormText(form, "color").trim() || null,
        );
      }
      await load();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Could not save this item.",
      );
    }
  };

  const submitCustomField = async (form: FormData) => {
    const type = getFormText(form, "type") as
      "text" | "number" | "date" | "boolean" | "url" | "select";
    const options =
      type === "select"
        ? getFormText(form, "options")
            .split(",")
            .map((option) => option.trim())
            .filter(Boolean)
            .map((option) => ({
              label: option,
              value: option.toLocaleLowerCase("en").replaceAll(/\s+/g, "_"),
            }))
        : [];
    try {
      await leadsApi.createCustomField({
        entityType: getFormText(form, "entityType") as "company" | "contact",
        isRequired: form.get("isRequired") === "on",
        key: getFormText(form, "key"),
        name: getFormText(form, "fieldName"),
        options,
        position: customFields.length,
        type,
      });
      await load();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not create this custom field.",
      );
    }
  };

  return (
    <>
      <PageHeader
        description={
          isLists
            ? "Build reusable audience groups without duplicating company or contact records."
            : "Maintain workspace-wide labels and prepare structured custom data."
        }
        eyebrow="Organization"
        title={isLists ? "Lead lists" : "Tags & custom fields"}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <Card className="overflow-hidden">
          <div className="border-b p-5">
            <h2 className="font-semibold">
              {isLists ? "Workspace lists" : "Reusable tags"}
            </h2>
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
              description={`Create a ${isLists ? "list" : "tag"} to start organizing your lead directory.`}
              title={`No ${mode} yet`}
            />
          ) : (
            <div className="divide-y">
              {items.map((item) => (
                <article className="flex items-center gap-4 p-4" key={item.id}>
                  <span className="bg-primary/10 text-primary grid size-10 place-items-center rounded-lg">
                    {isLists ? (
                      <ListFilter className="size-4" />
                    ) : (
                      <Tags className="size-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {item.name}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      {isLists
                        ? ((item as LeadListResponse).description ??
                          "No description")
                        : "Workspace tag"}
                    </p>
                  </div>
                  {!isLists ? (
                    <Badge
                      style={{
                        borderColor: (item as TagResponse).color ?? undefined,
                      }}
                    >
                      {(item as TagResponse).color ?? "Default"}
                    </Badge>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </Card>
        <Card className="h-fit p-5">
          <h2 className="font-semibold">
            Create {isLists ? "a list" : "a tag"}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Names are unique within this workspace.
          </p>
          <form action={submit} className="mt-5 space-y-3">
            <Input
              name="name"
              placeholder={isLists ? "Dubai Restaurants" : "High Priority"}
              required
            />
            {isLists ? (
              <Input name="description" placeholder="Optional description" />
            ) : (
              <Input
                defaultValue="#4F46E5"
                name="color"
                pattern="^#[0-9A-Fa-f]{6}$"
              />
            )}
            <Button className="w-full" type="submit">
              <Plus />
              Create
            </Button>
          </form>
        </Card>
      </div>
      {!isLists ? (
        <Card className="mt-6 overflow-hidden">
          <div className="border-b p-5">
            <div>
              <h2 className="font-semibold">Custom fields</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Structured company and contact attributes shared by this
                workspace.
              </p>
            </div>
          </div>
          {customFields.length === 0 ? (
            <EmptyState
              description="Define structured fields for information that does not belong in the standard profile."
              title="No custom fields yet"
            />
          ) : (
            <div className="divide-y">
              {customFields.map((field) => (
                <article
                  className="grid gap-2 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-center"
                  key={field.id}
                >
                  <div>
                    <p className="text-sm font-semibold">{field.name}</p>
                    <p className="text-muted-foreground text-xs">{field.key}</p>
                  </div>
                  <span className="text-muted-foreground text-sm capitalize">
                    {field.entityType}
                  </span>
                  <Badge>{field.type}</Badge>
                </article>
              ))}
            </div>
          )}
          <form
            action={submitCustomField}
            className="bg-muted/30 grid gap-3 border-t p-5 sm:grid-cols-2 lg:grid-cols-4"
          >
            <Input name="fieldName" placeholder="Field name" required />
            <Input
              name="key"
              pattern="^[a-z][a-z0-9_]*$"
              placeholder="machine_key"
              required
            />
            <select
              className="bg-card h-10 rounded-lg border px-3 text-sm"
              name="entityType"
            >
              <option value="company">Company</option>
              <option value="contact">Contact</option>
            </select>
            <select
              className="bg-card h-10 rounded-lg border px-3 text-sm"
              name="type"
            >
              {["text", "number", "date", "boolean", "url", "select"].map(
                (type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ),
              )}
            </select>
            <Input
              className="sm:col-span-2 lg:col-span-3"
              name="options"
              placeholder="Select options, comma separated (select fields only)"
            />
            <Button type="submit">
              <Plus />
              Add field
            </Button>
          </form>
        </Card>
      ) : null}
    </>
  );
};
