"use client";

import { Eye, EyeOff } from "lucide-react";
import * as React from "react";
import { fieldBase } from "@/components/ui/input";
import { cn } from "@/lib/cn";

export function PasswordInput({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  const [shown, setShown] = React.useState(false);
  return (
    <div className="relative">
      <input
        type={shown ? "text" : "password"}
        autoComplete="off"
        spellCheck={false}
        className={cn(fieldBase, "h-11 pr-11 pl-3.5", className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-label={shown ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
        aria-pressed={shown}
        className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-hover hover:text-foreground"
      >
        {shown ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
      </button>
    </div>
  );
}
