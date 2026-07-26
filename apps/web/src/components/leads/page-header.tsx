export const PageHeader = ({
  actions,
  description,
  eyebrow,
  title,
}: {
  readonly actions?: React.ReactNode;
  readonly description: string;
  readonly eyebrow?: string;
  readonly title: string;
}): React.JSX.Element => (
  <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div>
      {eyebrow === undefined ? null : (
        <p className="text-primary mb-2 text-xs font-semibold tracking-[0.14em] uppercase">
          {eyebrow}
        </p>
      )}
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
        {title}
      </h1>
      <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-6">
        {description}
      </p>
    </div>
    {actions}
  </header>
);
