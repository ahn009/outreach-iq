import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export const Card = ({
  className,
  ...properties
}: HTMLAttributes<HTMLDivElement>): React.JSX.Element => (
  <div
    className={cn("bg-card rounded-xl border shadow-sm", className)}
    {...properties}
  />
);
