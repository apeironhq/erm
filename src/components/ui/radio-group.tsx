"use client";

import { RadioGroup as RadioPrimitive } from "radix-ui";
import * as React from "react";
import { pilihan, pilihanRadix, titikRadio } from "./pilihan";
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
          className={cn("group flex items-start gap-3 rounded-field p-3 text-left", pilihan, pilihanRadix)}
        >
          <span className={cn(titikRadio, "mt-0.5 border-primary/35 group-data-[state=checked]:border-primary")}>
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
