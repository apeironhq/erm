import * as React from "react";
import { cn } from "@/lib/cn";
import { fieldBase, readOnlyField } from "./input";

export function Textarea({ className, rows = 3, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      rows={rows}
      className={cn(fieldBase, readOnlyField, "min-h-24 resize-y px-3.5 py-2.5 leading-[22px]", className)}
      {...props}
    />
  );
}
