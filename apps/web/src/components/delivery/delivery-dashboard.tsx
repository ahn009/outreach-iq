"use client";

import { CalendarClock, MailCheck, RefreshCw, Send } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingRows } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import {
  deliveryApi,
  type DeliveryView,
  type SenderIdentityView,
} from "@/lib/delivery-api";

const formatDate = (value: string): string =>
  new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

const activeStatus = new Set(["pending", "queued", "sending", "deferred"]);

export const DeliveryDashboard = ({
  scheduledOnly = false,
}: {
  readonly scheduledOnly?: boolean;
}): React.JSX.Element => {
  const [deliveries, setDeliveries] = useState<readonly DeliveryView[]>([]);
  const [senders, setSenders] = useState<readonly SenderIdentityView[]>([]);
  const [draftId, setDraftId] = useState("");
  const [senderIdentityId, setSenderIdentityId] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const [deliveryPage, availableSenders] = await Promise.all([
        deliveryApi.list(),
        deliveryApi.listSenders(),
      ]);
      setDeliveries(deliveryPage.items);
      setSenders(availableSenders);
      setSenderIdentityId(
        (current) => current || availableSenders[0]?.id || "",
      );
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Could not load deliveries.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const visibleDeliveries = useMemo(
    () =>
      scheduledOnly
        ? deliveries.filter(
            (delivery) =>
              delivery.scheduleMode !== "immediate" &&
              activeStatus.has(delivery.status),
          )
        : deliveries,
    [deliveries, scheduledOnly],
  );

  const submit = async (): Promise<void> => {
    setSubmitting(true);
    setError(null);
    try {
      const idempotencyKey = `ui-${crypto.randomUUID()}`;
      if (scheduledOnly) {
        if (scheduledFor.length === 0) {
          throw new Error("Choose a scheduled delivery time.");
        }
        await deliveryApi.schedule({
          draftId: draftId.trim(),
          idempotencyKey,
          requestedFor: new Date(scheduledFor).toISOString(),
          senderIdentityId,
          timezone,
        });
      } else {
        await deliveryApi.send({
          draftId: draftId.trim(),
          idempotencyKey,
          senderIdentityId,
          timezone,
        });
      }
      setDraftId("");
      setScheduledFor("");
      await load();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not plan the delivery.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const connectedSenders = senders.filter(
    (sender) => sender.connected && sender.status === "active",
  );

  return (
    <>
      <PageHeader
        description={
          scheduledOnly
            ? "Review timezone-aware future deliveries and plan approved drafts for a specific instant."
            : "Plan approved drafts through the transactional outbox and inspect their immutable delivery state."
        }
        eyebrow="Outbound delivery"
        title={scheduledOnly ? "Scheduled deliveries" : "Delivery queue"}
      />
      <Card className="mb-6 p-5">
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <label className="text-sm font-medium" htmlFor="delivery-draft">
              Approved email draft ID
            </label>
            <Input
              className="mt-2 font-mono"
              id="delivery-draft"
              onChange={(event) => setDraftId(event.target.value)}
              placeholder="00000000-0000-4000-8000-000000000000"
              value={draftId}
            />
          </div>
          <div>
            <label className="text-sm font-medium" htmlFor="delivery-sender">
              Active sender identity
            </label>
            <select
              className="border-input bg-background mt-2 h-10 w-full rounded-md border px-3 text-sm"
              id="delivery-sender"
              onChange={(event) => setSenderIdentityId(event.target.value)}
              value={senderIdentityId}
            >
              <option value="">Select a connected sender</option>
              {connectedSenders.map((sender) => (
                <option key={sender.id} value={sender.id}>
                  {sender.displayName} · {sender.email}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-sm font-medium" htmlFor="delivery-timezone">
              Scheduling timezone
            </label>
            <Input
              className="mt-2"
              id="delivery-timezone"
              onChange={(event) => setTimezone(event.target.value)}
              value={timezone}
            />
          </div>
          {scheduledOnly ? (
            <div>
              <label
                className="text-sm font-medium"
                htmlFor="delivery-scheduled-for"
              >
                Scheduled time
              </label>
              <Input
                className="mt-2"
                id="delivery-scheduled-for"
                onChange={(event) => setScheduledFor(event.target.value)}
                type="datetime-local"
                value={scheduledFor}
              />
            </div>
          ) : null}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted-foreground text-xs">
            The server revalidates approval, evidence quality, suppression,
            compliance, sender status, and tenant ownership before enqueueing.
          </p>
          <Button
            disabled={
              submitting ||
              draftId.trim().length === 0 ||
              senderIdentityId.length === 0
            }
            onClick={() => void submit()}
          >
            {scheduledOnly ? (
              <CalendarClock className="size-4" />
            ) : (
              <Send className="size-4" />
            )}
            {submitting
              ? "Planning…"
              : scheduledOnly
                ? "Schedule delivery"
                : "Send approved draft"}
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
      ) : visibleDeliveries.length === 0 ? (
        <Card>
          <EmptyState
            description={
              scheduledOnly
                ? "Schedule an approved draft to create the first future delivery."
                : "Approved email drafts will appear here after delivery planning."
            }
            title={
              scheduledOnly ? "No scheduled deliveries" : "No deliveries yet"
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {visibleDeliveries.map((delivery) => (
            <Link href={`/deliveries/${delivery.id}`} key={delivery.id}>
              <Card className="hover:border-primary/40 mb-3 flex flex-col gap-4 p-5 transition lg:flex-row lg:items-center">
                <div className="bg-primary/10 text-primary grid size-10 place-items-center rounded-xl">
                  <MailCheck className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">
                      Delivery {delivery.id.slice(0, 8)}
                    </p>
                    <Badge>{delivery.status}</Badge>
                    <Badge className="border bg-transparent">
                      {delivery.provider}
                    </Badge>
                    <Badge className="border bg-transparent">
                      {delivery.scheduleMode.replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground mt-2 truncate font-mono text-xs">
                    Draft {delivery.draftId} · {delivery.attemptCount} attempt
                    {delivery.attemptCount === 1 ? "" : "s"}
                  </p>
                  {delivery.lastFailureReason === null ? null : (
                    <p className="mt-2 text-sm text-red-700">
                      {delivery.lastFailureReason}
                    </p>
                  )}
                </div>
                <div className="text-muted-foreground flex items-center gap-2 text-xs">
                  <RefreshCw className="size-4" />
                  {formatDate(delivery.scheduledFor)}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
};
