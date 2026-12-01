"use client";

import { FileUp } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/cn";
import { fieldBase } from "./input";

type Props = Omit<React.ComponentProps<"input">, "type" | "onChange" | "value"> & {
  berkas: File | null;
  onBerkas: (f: File | null) => void;
};

export function FileInput({ berkas, onBerkas, className, id, ...props }: Props) {
  return (
    <label
      htmlFor={id}
      className={cn(
        fieldBase,
        "flex h-11 cursor-pointer items-center gap-3 pr-3.5 pl-1.5 has-[:focus-visible]:border-focus-ring",
        className,
      )}
    >
      <input
        {...props}
        id={id}
        type="file"
        className="sr-only"
        onChange={(e) => onBerkas(e.target.files?.[0] ?? null)}
      />
      <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-surface-selected px-3.5 text-table font-medium text-primary-text">
        <FileUp aria-hidden className="size-4" /> Pilih berkas
      </span>
      <span className={cn("min-w-0 truncate", berkas ? "text-foreground" : "text-muted-foreground")}>
        {berkas ? berkas.name : "Belum ada berkas dipilih"}
      </span>
    </label>
  );
}
