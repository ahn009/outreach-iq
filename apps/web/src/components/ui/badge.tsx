import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export const Badge = ({
  className,
  ...properties
}: HTMLAttributes<HTMLSpanElement>): React.JSX.Element => (
  <span
    className={cn(
      "bg-muted text-muted-foreground inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium",
      className,
    )}
    {...properties}
  />
);
