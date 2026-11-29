import * as React from "react";
import { cn } from "@/lib/cn";
import { fieldBase, readOnlyField } from "./input";

export function Textarea({ className, rows = 3, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      rows={rows}
      className={cn(fieldBase, readOnlyField, "min-h-20 resize-y px-3 py-2 leading-[21px]", className)}
      {...props}
    />
  );
}
