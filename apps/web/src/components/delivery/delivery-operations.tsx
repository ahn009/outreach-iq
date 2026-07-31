"use client";

import { Activity, Cable, ClockArrowUp, RefreshCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { DeliverySettingsNav } from "@/components/delivery/delivery-settings-nav";
import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingRows } from "@/components/ui/feedback";
import {
  deliveryApi,
  type ProviderStatusView,
  type QueueStatusView,
  type WebhookView,
} from "@/lib/delivery-api";

type OperationsView = "providers" | "retries" | "webhooks";

const pageCopy: Readonly<
  Record<
    OperationsView,
    {
      readonly active:
        "/delivery/providers" | "/delivery/retries" | "/delivery/webhooks";
      readonly description: string;
      readonly title: string;
    }
  >
> = {
  providers: {
    active: "/delivery/providers",
    description:
      "Provider capabilities are explicit so Gmail mailbox notifications are never misrepresented as delivery, open, or click tracking.",
    title: "Provider status",
  },
  retries: {
    active: "/delivery/retries",
    description:
      "Inspect waiting, delayed, active, failed, and dead-letter jobs without exposing message bodies or credentials.",
    title: "Retry queues",
  },
  webhooks: {
    active: "/delivery/webhooks",
    description:
      "Verified provider events are stored idempotently before asynchronous normalization and state transitions.",
    title: "Webhook activity",
  },
};

export const DeliveryOperations = ({
  view,
}: {
  readonly view: OperationsView;
}): React.JSX.Element => {
  const [providers, setProviders] = useState<ProviderStatusView>([]);
  const [queues, setQueues] = useState<QueueStatusView | null>(null);
  const [webhooks, setWebhooks] = useState<readonly WebhookView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const copy = pageCopy[view];

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      if (view === "providers") {
        setProviders(await deliveryApi.providerStatus());
      } else if (view === "retries") {
        setQueues(await deliveryApi.queueStatus());
      } else {
        setWebhooks(await deliveryApi.listWebhooks());
      }
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not load delivery operations.",
      );
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  return (
    <>
      <PageHeader
        description={copy.description}
        eyebrow="Delivery operations"
        title={copy.title}
      />
      <DeliverySettingsNav active={copy.active} />
      {error === null ? null : (
        <div className="mb-5">
          <ErrorState message={error} />
        </div>
      )}
      {loading ? (
        <Card>
          <LoadingRows />
        </Card>
      ) : view === "providers" ? (
        <ProviderCards providers={providers} />
      ) : view === "retries" ? (
        <QueueCards status={queues} />
      ) : (
        <WebhookCards webhooks={webhooks} />
      )}
    </>
  );
};

const ProviderCards = ({
  providers,
}: {
  readonly providers: ProviderStatusView;
}): React.JSX.Element => (
  <div className="grid gap-4 md:grid-cols-2">
    {providers.map((provider) => (
      <Card className="p-5" key={provider.provider}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Cable className="text-primary size-5" />
            <p className="font-semibold capitalize">{provider.provider}</p>
          </div>
          <Badge>{provider.configured ? "configured" : "not configured"}</Badge>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-muted-foreground">Sending</dt>
            <dd>{provider.supportsSending ? "Supported" : "Unavailable"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Delivery events</dt>
            <dd>
              {provider.supportsDeliveryEvents ? "Supported" : "Not provided"}
            </dd>
          </div>
        </dl>
      </Card>
    ))}
  </div>
);

const QueueCards = ({
  status,
}: {
  readonly status: QueueStatusView | null;
}): React.JSX.Element => {
  if (status === null || !status.available) {
    return (
      <Card>
        <EmptyState
          description="Enable outbound delivery and configure Redis to inspect queue state."
          title="Queue runtime unavailable"
        />
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      {status.queues.map((queue) => (
        <Card className="p-5" key={queue.name}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <RefreshCcw className="text-primary size-5" />
              <p className="font-semibold">{queue.name}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {Object.entries(queue.counts).map(([state, count]) => (
                <Badge className="border bg-transparent" key={state}>
                  {state}: {count}
                </Badge>
              ))}
            </div>
          </div>
          {queue.jobs.length === 0 ? (
            <p className="text-muted-foreground mt-4 text-sm">No jobs.</p>
          ) : (
            <div className="mt-4 divide-y rounded-lg border">
              {queue.jobs.map((job) => (
                <div
                  className="flex flex-col gap-2 p-3 text-sm sm:flex-row sm:items-center"
                  key={`${queue.name}-${job.id}`}
                >
                  <ClockArrowUp className="text-muted-foreground size-4" />
                  <span className="font-mono text-xs">
                    {job.deliveryId ?? job.id ?? "unknown"}
                  </span>
                  <span className="text-muted-foreground sm:ml-auto">
                    {job.attemptsMade} attempts
                  </span>
                  {job.failedReason === null ? null : (
                    <span className="text-red-700">{job.failedReason}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
};

const WebhookCards = ({
  webhooks,
}: {
  readonly webhooks: readonly WebhookView[];
}): React.JSX.Element => {
  if (webhooks.length === 0) {
    return (
      <Card>
        <EmptyState
          description="Verified Gmail mailbox history and future transactional provider events will appear here."
          title="No webhook activity"
        />
      </Card>
    );
  }
  return (
    <Card className="overflow-hidden">
      <div className="divide-y">
        {webhooks.map((event) => (
          <div className="flex flex-col gap-3 p-4 sm:flex-row" key={event.id}>
            <Activity className="text-primary mt-0.5 size-5" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {event.provider} · {event.eventType}
              </p>
              <p className="text-muted-foreground mt-1 truncate font-mono text-xs">
                {event.providerEventId}
              </p>
              {event.failureReason === null ? null : (
                <p className="mt-2 text-sm text-amber-700">
                  {event.failureReason}
                </p>
              )}
            </div>
            <Badge>{event.status}</Badge>
          </div>
        ))}
      </div>
    </Card>
  );
};
