import * as React from "react";

import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.ComponentProps<"input">
>(({ className, type, ...properties }, reference) => (
  <input
    className={cn(
      "border-border bg-card placeholder:text-muted-foreground focus-visible:ring-ring h-10 w-full rounded-lg border px-3 text-sm shadow-sm transition outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50",
      className,
    )}
    ref={reference}
    type={type}
    {...properties}
  />
));
Input.displayName = "Input";
