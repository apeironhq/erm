"use client";

import { Command } from "cmdk";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/cn";
import { fieldBase } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export type ComboboxItem = { value: string; label: string; detail?: string };

type ComboboxProps = {
  id?: string;
  value: string | null;
  onValueChange: (value: string | null, item: ComboboxItem | null) => void;
  items: ComboboxItem[];
  selectedLabel?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  loading?: boolean;
  onSearch?: (query: string) => void;
  disabled?: boolean;
  className?: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
};

export function Combobox({
  id,
  value,
  onValueChange,
  items,
  selectedLabel,
  placeholder = "Pilih…",
  searchPlaceholder = "Cari…",
  emptyText = "Tidak ada hasil yang cocok.",
  loading,
  onSearch,
  disabled,
  className,
  ...aria
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const listId = React.useId();
  const current = items.find((i) => i.value === value);
  const label = current?.label ?? selectedLabel;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          disabled={disabled}
          {...aria}
          className={cn(fieldBase, "flex h-9 items-center justify-between gap-2 px-3 text-left", className)}
        >
          <span className={cn("truncate", !label && "text-muted-foreground")}>{label ?? placeholder}</span>
          <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[max(var(--radix-popover-trigger-width),320px)] p-0">
        <Command shouldFilter={!onSearch} loop className="flex flex-col">
          <div className="border-b border-border p-1.5">
            <Command.Input
              value={query}
              onValueChange={(q) => {
                setQuery(q);
                onSearch?.(q);
              }}
              placeholder={searchPlaceholder}
              className="h-8 w-full rounded-[6px] bg-transparent px-2 text-body outline-none placeholder:text-muted-foreground"
            />
          </div>
          <Command.List id={listId} className="max-h-72 overflow-y-auto p-1">
            {loading && (
              <Command.Loading>
                <div className="flex items-center gap-2 px-2.5 py-2 text-body text-muted-foreground">
                  <Loader2 aria-hidden className="size-4 animate-spin" />
                  Mencari…
                </div>
              </Command.Loading>
            )}
            {!loading && (
              <Command.Empty className="px-2.5 py-2 text-body text-muted-foreground">{emptyText}</Command.Empty>
            )}
            {items.map((item) => (
              <Command.Item
                key={item.value}
                value={`${item.label} ${item.detail ?? ""} ${item.value}`}
                onSelect={() => {
                  const same = item.value === value;
                  onValueChange(same ? null : item.value, same ? null : item);
                  setOpen(false);
                }}
                className="flex cursor-default items-start gap-2 rounded-[6px] px-2.5 py-1.5 text-body outline-none data-[selected=true]:bg-surface-hover"
              >
                <Check
                  aria-hidden
                  className={cn(
                    "mt-0.5 size-4 shrink-0 text-primary-text",
                    item.value === value ? "opacity-100" : "opacity-0",
                  )}
                />
                <span className="min-w-0">
                  <span className="block">{item.label}</span>
                  {item.detail && <span className="block text-caption text-muted-foreground">{item.detail}</span>}
                </span>
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
