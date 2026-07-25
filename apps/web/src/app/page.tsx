import { ArrowRight, BrainCircuit, Database, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";

const foundationItems = [
  {
    description:
      "Independent web, API, packages, and infrastructure boundaries.",
    icon: Database,
    title: "Modular monorepo",
  },
  {
    description:
      "Strict TypeScript, validated configuration, and structured logs.",
    icon: ShieldCheck,
    title: "Safe by default",
  },
  {
    description:
      "A clean path for research, generation, approval, and delivery.",
    icon: BrainCircuit,
    title: "AI-ready architecture",
  },
] as const;

const HomePage = (): React.JSX.Element => (
  <main className="relative isolate min-h-screen overflow-hidden px-6 py-10 sm:px-10 lg:px-16">
    <div
      aria-hidden="true"
      className="absolute inset-x-0 top-0 -z-10 h-96 bg-[radial-gradient(circle_at_top_right,oklch(0.83_0.11_257_/_0.45),transparent_55%)]"
    />

    <nav className="mx-auto flex max-w-6xl items-center justify-between">
      <div className="flex items-center gap-3">
        <div className="bg-primary text-primary-foreground grid size-10 place-items-center rounded-xl font-semibold">
          IQ
        </div>
        <span className="text-lg font-semibold tracking-tight">
          Outreach IQ
        </span>
      </div>
      <span className="bg-card text-muted-foreground rounded-full border px-3 py-1 text-xs font-medium shadow-sm">
        Foundation · Phase 1
      </span>
    </nav>

    <section className="mx-auto grid max-w-6xl gap-14 pt-28 pb-20 lg:grid-cols-[1.25fr_0.75fr] lg:items-end">
      <div>
        <p className="text-primary mb-5 text-sm font-semibold tracking-[0.18em] uppercase">
          Intelligent outreach, grounded in evidence
        </p>
        <h1 className="max-w-3xl text-5xl font-semibold tracking-[-0.045em] text-balance sm:text-6xl lg:text-7xl">
          Turn prospect research into conversations.
        </h1>
        <p className="text-muted-foreground mt-7 max-w-2xl text-lg leading-8 text-pretty">
          Outreach IQ is being built to research each business, find relevant
          opportunities, and create authentic emails with human approval at the
          center.
        </p>
        <Button className="mt-9" disabled size="lg">
          Foundation ready
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>

      <div className="bg-card/85 rounded-2xl border p-2 shadow-[0_24px_80px_-36px_oklch(0.35_0.15_258_/_0.4)] backdrop-blur">
        <div className="bg-background rounded-xl border p-5">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">System foundation</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Initial architecture status
              </p>
            </div>
            <span className="flex items-center gap-2 text-xs font-medium text-emerald-700">
              <span className="size-2 rounded-full bg-emerald-500" />
              Operational
            </span>
          </div>

          <div className="space-y-3">
            {foundationItems.map((item) => {
              const Icon = item.icon;

              return (
                <article
                  className="bg-card flex gap-4 rounded-xl border p-4"
                  key={item.title}
                >
                  <div className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-lg">
                    <Icon aria-hidden="true" className="size-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold">{item.title}</h2>
                    <p className="text-muted-foreground mt-1 text-sm leading-5">
                      {item.description}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  </main>
);

export default HomePage;
