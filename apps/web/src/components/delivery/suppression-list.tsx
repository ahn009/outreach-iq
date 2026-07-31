"use client";

import { Ban, ShieldX, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { DeliverySettingsNav } from "@/components/delivery/delivery-settings-nav";
import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingRows } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { deliveryApi, type SuppressionView } from "@/lib/delivery-api";

export const SuppressionList = (): React.JSX.Element => {
  const [items, setItems] = useState<readonly SuppressionView[]>([]);
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      setItems(await deliveryApi.listSuppressions());
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not load suppressions.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const add = async (): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      await deliveryApi.addSuppression(
        email.trim(),
        notes.trim().length === 0 ? null : notes.trim(),
      );
      setEmail("");
      setNotes("");
      await load();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Could not add suppression.",
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item: SuppressionView): Promise<void> => {
    setError(null);
    try {
      await deliveryApi.removeSuppression(item.id, item.version);
      await load();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not remove suppression.",
      );
    }
  };

  return (
    <>
      <PageHeader
        description="Recipients on global or workspace suppression lists are denied before outbox enqueueing and rechecked immediately before provider delivery."
        eyebrow="Delivery settings"
        title="Suppression list"
      />
      <DeliverySettingsNav active="/delivery/suppressions" />
      <Card className="mb-6 p-5">
        <div className="flex items-center gap-2">
          <ShieldX className="text-primary size-5" />
          <h2 className="font-semibold">Manual suppression</h2>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
          <label className="text-sm font-medium">
            Recipient email
            <Input
              className="mt-2"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="recipient@example.com"
              type="email"
              value={email}
            />
          </label>
          <label className="text-sm font-medium">
            Notes
            <Input
              className="mt-2"
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Reason or source"
              value={notes}
            />
          </label>
          <Button
            disabled={saving || email.trim().length === 0}
            onClick={() => void add()}
          >
            <Ban className="size-4" />
            Suppress recipient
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
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            description="Manual, bounce, complaint, and unsubscribe suppressions will appear here."
            title="No workspace suppressions"
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y">
            {items.map((item) => (
              <div
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
                key={item.id}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.normalizedEmail}</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Source: {item.source}
                    {item.notes === null ? "" : ` · ${item.notes}`}
                  </p>
                </div>
                <Badge>{item.reason}</Badge>
                <Button
                  aria-label={`Remove suppression for ${item.normalizedEmail}`}
                  onClick={() => void remove(item)}
                  size="icon"
                  variant="ghost"
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}
    </>
  );
};
