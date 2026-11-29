import * as React from "react";
import { cn } from "@/lib/cn";

export const fieldBase =
  "w-full rounded-field border border-control-border bg-surface text-body text-foreground placeholder:text-muted-foreground transition-colors duration-150 outline-none focus-visible:border-focus-ring focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus-ring aria-invalid:border-danger aria-invalid:focus-visible:outline-danger disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-70";

export const readOnlyField = "read-only:border-border read-only:bg-surface-subtle";

export function Input({ className, type = "text", ...props }: React.ComponentProps<"input">) {
  return (
    <input type={type} data-slot="input" className={cn(fieldBase, readOnlyField, "h-9 px-3", className)} {...props} />
  );
}
