"use client";

import { RadioGroup as RadioPrimitive } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/cn";

export type RadioOption = { value: string; label: string; description?: string; icon?: React.ReactNode };

type RadioCardsProps = {
  value: string;
  onValueChange: (value: string) => void;
  options: RadioOption[];
  label: string;
  className?: string;
};

export function RadioCards({ value, onValueChange, options, label, className }: RadioCardsProps) {
  return (
    <RadioPrimitive.Root
      aria-label={label}
      value={value}
      onValueChange={onValueChange}
      className={cn("grid gap-2 sm:grid-cols-3", className)}
    >
      {options.map((o) => (
        <RadioPrimitive.Item
          key={o.value}
          value={o.value}
          className={cn(
            "flex items-start gap-3 rounded-panel border border-border bg-surface p-3 text-left transition-colors duration-150",
            "hover:bg-surface-hover data-[state=checked]:border-primary data-[state=checked]:bg-surface-selected",
          )}
        >
          <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-control-border">
            <RadioPrimitive.Indicator className="size-2 rounded-full bg-primary-fill" />
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-2 text-body font-medium text-foreground">
              {o.icon}
              {o.label}
            </span>
            {o.description && <span className="mt-0.5 block text-caption text-muted-foreground">{o.description}</span>}
          </span>
        </RadioPrimitive.Item>
      ))}
    </RadioPrimitive.Root>
  );
}
