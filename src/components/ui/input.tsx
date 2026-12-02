import * as React from "react";
import { cn } from "@/lib/cn";

export const fieldBase =
  "w-full rounded-field border border-field-line bg-field kilau text-body text-foreground backdrop-blur-md placeholder:text-muted-foreground transition-colors duration-150 outline-none hover:border-primary/35 hover:bg-field-hover focus-visible:border-focus-ring focus-visible:bg-field-hover focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-1 focus-visible:outline-focus-ring aria-invalid:border-danger aria-invalid:focus-visible:border-danger aria-invalid:focus-visible:outline-danger disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-70";

export const readOnlyField = "read-only:border-border read-only:bg-surface-subtle/60";

export function Input({ className, type = "text", ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(fieldBase, readOnlyField, "h-11 px-3.5", className)}
      {...props}
    />
  );
}
