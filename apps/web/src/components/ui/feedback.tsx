import { AlertCircle, Inbox } from "lucide-react";

export const EmptyState = ({
  description,
  title,
}: {
  readonly description: string;
  readonly title: string;
}): React.JSX.Element => (
  <div className="grid min-h-64 place-items-center p-8 text-center">
    <div>
      <span className="bg-muted text-muted-foreground mx-auto grid size-12 place-items-center rounded-full">
        <Inbox className="size-5" />
      </span>
      <h3 className="mt-4 font-semibold">{title}</h3>
      <p className="text-muted-foreground mt-2 max-w-sm text-sm">
        {description}
      </p>
    </div>
  </div>
);

export const ErrorState = ({ message }: { readonly message: string }) => (
  <div className="border-destructive/20 bg-destructive/5 text-destructive flex items-start gap-3 rounded-xl border p-4 text-sm">
    <AlertCircle className="mt-0.5 size-4 shrink-0" />
    <p>{message}</p>
  </div>
);

export const LoadingRows = (): React.JSX.Element => (
  <div aria-label="Loading" className="space-y-3 p-5">
    {Array.from({ length: 5 }, (_, index) => (
      <div className="bg-muted h-12 animate-pulse rounded-lg" key={index} />
    ))}
  </div>
);
