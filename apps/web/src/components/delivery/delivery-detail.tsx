"use client";

import { Ban, Clock3, Mail, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingRows } from "@/components/ui/feedback";
import { deliveryApi, type DeliveryDetailView } from "@/lib/delivery-api";

const formatDate = (value: string): string =>
  new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "long",
  }).format(new Date(value));

const cancellable = new Set(["pending", "queued", "deferred"]);

export const DeliveryDetail = ({
  deliveryId,
}: {
  readonly deliveryId: string;
}): React.JSX.Element => {
  const [delivery, setDelivery] = useState<DeliveryDetailView | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      setDelivery(await deliveryApi.get(deliveryId));
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Could not load delivery.",
      );
    } finally {
      setLoading(false);
    }
  }, [deliveryId]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const cancel = async (): Promise<void> => {
    if (delivery === null) {
      return;
    }
    setCancelling(true);
    setError(null);
    try {
      await deliveryApi.cancel(delivery.id, delivery.version);
      await load();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Could not cancel delivery.",
      );
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <LoadingRows />
      </Card>
    );
  }
  if (error !== null && delivery === null) {
    return <ErrorState message={error} />;
  }
  if (delivery === null) {
    return <ErrorState message="The delivery was not found." />;
  }

  return (
    <>
      <PageHeader
        description="Immutable provider attempts, state transitions, and delivery metadata for this approved draft."
        eyebrow="Delivery timeline"
        title={
          delivery.message?.subject ?? `Delivery ${delivery.id.slice(0, 8)}`
        }
      />
      {error === null ? null : (
        <div className="mb-5">
          <ErrorState message={error} />
        </div>
      )}
      <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-muted-foreground text-xs font-medium uppercase">
            Status
          </p>
          <Badge className="mt-2">{delivery.status}</Badge>
        </Card>
        <Card className="p-4">
          <p className="text-muted-foreground text-xs font-medium uppercase">
            Provider
          </p>
          <p className="mt-2 font-semibold">{delivery.provider}</p>
        </Card>
        <Card className="p-4">
          <p className="text-muted-foreground text-xs font-medium uppercase">
            Attempts
          </p>
          <p className="mt-2 font-semibold">{delivery.attemptCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-muted-foreground text-xs font-medium uppercase">
            Scheduled
          </p>
          <p className="mt-2 text-sm font-semibold">
            {formatDate(delivery.scheduledFor)}
          </p>
        </Card>
      </div>
      <div className="mb-6 flex justify-end">
        <Button
          disabled={cancelling || !cancellable.has(delivery.status)}
          onClick={() => void cancel()}
          variant="outline"
        >
          <Ban className="size-4" />
          {cancelling ? "Cancelling…" : "Cancel delivery"}
        </Button>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <Mail className="text-primary size-5" />
            <h2 className="font-semibold">Immutable message</h2>
          </div>
          {delivery.message === null ? (
            <p className="text-muted-foreground text-sm">
              Message content is unavailable.
            </p>
          ) : (
            <>
              <dl className="mb-5 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">Recipient</dt>
                  <dd>{delivery.message.recipientEmail}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Message ID</dt>
                  <dd className="font-mono text-xs break-all">
                    {delivery.message.stableMessageId}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-muted-foreground">Provider message ID</dt>
                  <dd className="font-mono text-xs break-all">
                    {delivery.providerMessageId ?? "Not assigned"}
                  </dd>
                </div>
              </dl>
              <div className="bg-muted/40 rounded-lg border p-4">
                <p className="mb-3 font-semibold">{delivery.message.subject}</p>
                <pre className="font-sans text-sm whitespace-pre-wrap">
                  {delivery.message.bodyText}
                </pre>
              </div>
            </>
          )}
        </Card>
        <div className="space-y-6">
          <Card className="p-5">
            <div className="mb-4 flex items-center gap-2">
              <Clock3 className="text-primary size-5" />
              <h2 className="font-semibold">State timeline</h2>
            </div>
            <ol className="space-y-4">
              {delivery.events.map((event) => (
                <li className="relative border-l pl-4" key={event.id}>
                  <span className="bg-primary absolute top-1.5 -left-1.5 size-3 rounded-full" />
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{event.toStatus}</Badge>
                    <span className="text-muted-foreground text-xs">
                      {formatDate(event.occurredAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm">
                    {event.reason ?? event.reasonCode ?? "State updated"}
                  </p>
                </li>
              ))}
            </ol>
          </Card>
          <Card className="p-5">
            <div className="mb-4 flex items-center gap-2">
              <ShieldCheck className="text-primary size-5" />
              <h2 className="font-semibold">Provider attempts</h2>
            </div>
            {delivery.attempts.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No provider attempts have started.
              </p>
            ) : (
              <div className="space-y-3">
                {delivery.attempts.map((attempt) => (
                  <div className="rounded-lg border p-3" key={attempt.id}>
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium">
                        Attempt {attempt.attemptNumber} · event{" "}
                        {attempt.sequence}
                      </p>
                      <Badge className="border bg-transparent">
                        {attempt.status.replaceAll("_", " ")}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground mt-2 text-xs">
                      {attempt.latencyMs === null
                        ? "Latency pending"
                        : `${attempt.latencyMs} ms`}
                    </p>
                    {attempt.failureReason === null ? null : (
                      <p className="mt-2 text-sm text-red-700">
                        {attempt.failureReason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
};
