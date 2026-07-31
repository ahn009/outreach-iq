"use client";

import {
  Building2,
  ChevronDown,
  ContactRound,
  History,
  FlaskConical,
  Bot,
  BrainCircuit,
  MailCheck,
  Send,
  Settings2,
  ListFilter,
  Menu,
  Tags,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const navigation = [
  { href: "/companies", icon: Building2, label: "Companies" },
  { href: "/contacts", icon: ContactRound, label: "Contacts" },
  { href: "/lists", icon: ListFilter, label: "Lead lists" },
  { href: "/tags", icon: Tags, label: "Tags & fields" },
  { href: "/imports/new", icon: Upload, label: "Import leads" },
  { href: "/imports", icon: History, label: "Import history" },
  { href: "/research", icon: FlaskConical, label: "Research" },
  { href: "/ai", icon: Bot, label: "AI operations" },
  {
    href: "/ai/intelligence",
    icon: BrainCircuit,
    label: "Business intelligence",
  },
  { href: "/email-drafts", icon: MailCheck, label: "Email drafts" },
  { href: "/deliveries", icon: Send, label: "Delivery queue" },
  {
    href: "/sender-identities",
    icon: Settings2,
    label: "Delivery settings",
  },
] as const;

export const AppShell = ({
  children,
}: {
  readonly children: React.ReactNode;
}): React.JSX.Element => {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const sidebar = (
    <>
      <div className="flex h-16 items-center gap-3 border-b px-5">
        <div className="bg-primary text-primary-foreground grid size-9 place-items-center rounded-xl text-sm font-bold">
          IQ
        </div>
        <div>
          <p className="font-semibold tracking-tight">Outreach IQ</p>
          <p className="text-muted-foreground text-xs">Lead workspace</p>
        </div>
      </div>
      <nav aria-label="Lead management" className="space-y-1 p-3">
        {navigation.map(({ href, icon: Icon, label }) => {
          const active =
            pathname === href ||
            (href === "/ai" &&
              pathname.startsWith("/ai/") &&
              !pathname.startsWith("/ai/intelligence")) ||
            (href !== "/imports" &&
              href !== "/ai" &&
              pathname.startsWith(`${href}/`));
          return (
            <Link
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition",
                active
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
              href={href}
              key={href}
              onClick={() => setOpen(false)}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto border-t p-3">
        <button className="hover:bg-muted flex w-full items-center gap-3 rounded-lg p-2 text-left">
          <span className="bg-primary/10 text-primary grid size-9 place-items-center rounded-full text-xs font-semibold">
            OI
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">
              My workspace
            </span>
            <span className="text-muted-foreground block truncate text-xs">
              Active tenant
            </span>
          </span>
          <ChevronDown className="text-muted-foreground size-4" />
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="bg-card fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col border-r lg:flex">
        {sidebar}
      </aside>
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Close navigation"
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <aside className="bg-card relative flex h-full w-[280px] flex-col shadow-2xl">
            {sidebar}
            <Button
              aria-label="Close navigation"
              className="absolute top-3 right-3"
              onClick={() => setOpen(false)}
              size="icon"
              variant="ghost"
            >
              <X />
            </Button>
          </aside>
        </div>
      ) : null}
      <div className="lg:col-start-2">
        <header className="bg-background/90 sticky top-0 z-30 flex h-16 items-center border-b px-4 backdrop-blur lg:px-8">
          <Button
            aria-label="Open navigation"
            className="lg:hidden"
            onClick={() => setOpen(true)}
            size="icon"
            variant="ghost"
          >
            <Menu />
          </Button>
          <p className="ml-auto text-xs font-medium text-emerald-700">
            <span className="mr-2 inline-block size-2 rounded-full bg-emerald-500" />
            Tenant protected
          </p>
        </header>
        <main className="mx-auto max-w-[1440px] p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
};
