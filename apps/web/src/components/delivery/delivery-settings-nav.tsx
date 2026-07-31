import Link from "next/link";

import { cn } from "@/lib/utils";

const links = [
  { href: "/sender-identities", label: "Sender identities" },
  { href: "/delivery/providers", label: "Provider status" },
  { href: "/delivery/suppressions", label: "Suppression list" },
  { href: "/delivery/retries", label: "Retry queues" },
  { href: "/delivery/webhooks", label: "Webhook activity" },
] as const;

export const DeliverySettingsNav = ({
  active,
}: {
  readonly active: (typeof links)[number]["href"];
}): React.JSX.Element => (
  <nav
    aria-label="Delivery operations"
    className="mb-6 flex gap-2 overflow-x-auto pb-1"
  >
    {links.map((link) => (
      <Link
        className={cn(
          "rounded-full border px-3 py-1.5 text-sm font-medium whitespace-nowrap transition",
          active === link.href
            ? "bg-primary text-primary-foreground border-primary"
            : "bg-card hover:border-primary/40",
        )}
        href={link.href}
        key={link.href}
      >
        {link.label}
      </Link>
    ))}
  </nav>
);
