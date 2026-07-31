"use client";

import { KeyRound, MailPlus, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { DeliverySettingsNav } from "@/components/delivery/delivery-settings-nav";
import { PageHeader } from "@/components/leads/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingRows } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import {
  deliveryApi,
  type ComplianceView,
  type SenderIdentityView,
} from "@/lib/delivery-api";

const emptySender = {
  dailyQuota: "100",
  displayName: "",
  email: "",
  hourlyQuota: "20",
  signature: "",
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
};

const senderFields = [
  ["displayName", "Display name", "Ahsan"],
  ["email", "Gmail address", "sender@example.com"],
  ["hourlyQuota", "Hourly quota", "20"],
  ["dailyQuota", "Daily quota", "100"],
  ["timezone", "IANA timezone", "Asia/Karachi"],
  ["signature", "Signature", "Regards,\nAhsan"],
] as const;

export const SenderIdentities = (): React.JSX.Element => {
  const [senders, setSenders] = useState<readonly SenderIdentityView[]>([]);
  const [compliance, setCompliance] = useState<ComplianceView>(null);
  const [sender, setSender] = useState(emptySender);
  const [companyName, setCompanyName] = useState("");
  const [postalAddress, setPostalAddress] = useState("");
  const [unsubscribeText, setUnsubscribeText] = useState(
    "You are receiving this business outreach because your contact information is publicly available.",
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const [availableSenders, profile] = await Promise.all([
        deliveryApi.listSenders(),
        deliveryApi.getCompliance(),
      ]);
      setSenders(availableSenders);
      setCompliance(profile);
      if (profile !== null) {
        setCompanyName(profile.companyName);
        setPostalAddress(profile.postalAddress);
        setUnsubscribeText(profile.unsubscribeText);
      }
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not load sender settings.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const createSender = async (): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      await deliveryApi.createSender({
        dailyQuota: Number(sender.dailyQuota),
        displayName: sender.displayName.trim(),
        email: sender.email.trim(),
        hourlyQuota: Number(sender.hourlyQuota),
        signature:
          sender.signature.trim().length === 0 ? null : sender.signature.trim(),
        timezone: sender.timezone.trim(),
      });
      setSender(emptySender);
      await load();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not create sender identity.",
      );
    } finally {
      setSaving(false);
    }
  };

  const saveCompliance = async (): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      await deliveryApi.upsertCompliance({
        companyName: companyName.trim(),
        expectedVersion: compliance?.version ?? null,
        isEnabled: true,
        postalAddress: postalAddress.trim(),
        unsubscribeText: unsubscribeText.trim(),
      });
      await load();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not save compliance settings.",
      );
    } finally {
      setSaving(false);
    }
  };

  const connect = async (id: string): Promise<void> => {
    setError(null);
    try {
      const result = await deliveryApi.connectGmail(id);
      window.location.assign(result.authorizationUrl);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not start Gmail authorization.",
      );
    }
  };

  return (
    <>
      <PageHeader
        description="Manage tenant-scoped sender identities, least-privilege Gmail authorization, quotas, and required postal compliance."
        eyebrow="Delivery settings"
        title="Sender identities"
      />
      <DeliverySettingsNav active="/sender-identities" />
      {error === null ? null : (
        <div className="mb-5">
          <ErrorState message={error} />
        </div>
      )}
      {loading ? (
        <Card className="mb-6">
          <LoadingRows />
        </Card>
      ) : (
        <div className="mb-6 grid gap-4 lg:grid-cols-2">
          {senders.map((identity) => (
            <Card className="p-5" key={identity.id}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-semibold">{identity.displayName}</p>
                  <p className="text-muted-foreground text-sm">
                    {identity.email}
                  </p>
                </div>
                <Badge>{identity.status.replaceAll("_", " ")}</Badge>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-muted-foreground">Hourly quota</dt>
                  <dd>{identity.hourlyQuota}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Daily quota</dt>
                  <dd>{identity.dailyQuota}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-muted-foreground">Timezone</dt>
                  <dd>{identity.timezone}</dd>
                </div>
              </dl>
              <Button
                className="mt-4"
                onClick={() => void connect(identity.id)}
                variant={identity.connected ? "outline" : "default"}
              >
                <KeyRound className="size-4" />
                {identity.connected ? "Reconnect Gmail" : "Connect Gmail"}
              </Button>
            </Card>
          ))}
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <MailPlus className="text-primary size-5" />
            <h2 className="font-semibold">Add Gmail sender</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {senderFields.map(([key, label, placeholder]) => (
              <label className="text-sm font-medium" key={key}>
                {label}
                <Input
                  className="mt-2"
                  onChange={(event) =>
                    setSender((current) => ({
                      ...current,
                      [key]: event.target.value,
                    }))
                  }
                  placeholder={placeholder}
                  value={sender[key]}
                />
              </label>
            ))}
          </div>
          <Button
            className="mt-4"
            disabled={
              saving ||
              sender.displayName.trim().length === 0 ||
              sender.email.trim().length === 0
            }
            onClick={() => void createSender()}
          >
            <MailPlus className="size-4" />
            Add sender identity
          </Button>
        </Card>
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <ShieldCheck className="text-primary size-5" />
            <h2 className="font-semibold">Workspace compliance</h2>
          </div>
          <div className="space-y-4">
            <label className="block text-sm font-medium">
              Legal company name
              <Input
                className="mt-2"
                onChange={(event) => setCompanyName(event.target.value)}
                value={companyName}
              />
            </label>
            <label className="block text-sm font-medium">
              Postal address
              <Input
                className="mt-2"
                onChange={(event) => setPostalAddress(event.target.value)}
                value={postalAddress}
              />
            </label>
            <label className="block text-sm font-medium">
              Unsubscribe notice
              <Input
                className="mt-2"
                onChange={(event) => setUnsubscribeText(event.target.value)}
                value={unsubscribeText}
              />
            </label>
          </div>
          <Button
            className="mt-4"
            disabled={
              saving ||
              companyName.trim().length === 0 ||
              postalAddress.trim().length === 0 ||
              unsubscribeText.trim().length === 0
            }
            onClick={() => void saveCompliance()}
          >
            Save compliance profile
          </Button>
        </Card>
      </div>
    </>
  );
};
