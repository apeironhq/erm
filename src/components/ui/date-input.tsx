"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import * as React from "react";
import { DayPicker } from "react-day-picker";
import { id as localeId } from "react-day-picker/locale";
import { cn } from "@/lib/cn";
import { isTanggalValid, parseTanggalInput, toInputTanggal } from "@/lib/time";
import { fieldBase } from "./input";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "./popover";

type DateInputProps = {
  id?: string;
  value: string | null;
  onValueChange: (iso: string | null) => void;
  onInvalid?: (raw: string) => void;
  fromYear?: number;
  toYear?: number;
  disabled?: boolean;
  className?: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
};

function isoToDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function dateToIso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function DateInput({
  id,
  value,
  onValueChange,
  onInvalid,
  fromYear = 1900,
  toYear = new Date().getFullYear() + 5,
  disabled,
  className,
  ...aria
}: DateInputProps) {
  const [text, setText] = React.useState(value ? toInputTanggal(value) : "");
  const [open, setOpen] = React.useState(false);
  const [prevValue, setPrevValue] = React.useState(value);

  if (value !== prevValue) {
    setPrevValue(value);
    setText(value ? toInputTanggal(value) : "");
  }

  const commit = () => {
    const raw = text.trim();
    if (!raw) {
      if (value !== null) onValueChange(null);
      return;
    }
    const iso = parseTanggalInput(raw);
    if (iso) {
      setText(toInputTanggal(iso));
      if (iso !== value) onValueChange(iso);
    } else {
      onInvalid?.(raw);
    }
  };

  const selected = value && isTanggalValid(value) ? isoToDate(value) : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className={cn("relative", className)}>
          <input
            id={id}
            inputMode="numeric"
            placeholder="dd/mm/yyyy"
            value={text}
            disabled={disabled}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commit();
              }
            }}
            {...aria}
            className={cn(fieldBase, "h-11 pr-10 pl-3.5 tabular")}
          />
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              aria-label="Buka kalender"
              className="absolute top-1/2 right-1 flex size-7 -translate-y-1/2 items-center justify-center rounded-[6px] text-muted-foreground hover:bg-surface-hover hover:text-foreground"
            >
              <CalendarDays aria-hidden className="size-4" />
            </button>
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent align="end" className="p-3">
        <DayPicker
          mode="single"
          locale={localeId}
          weekStartsOn={1}
          captionLayout="dropdown"
          startMonth={new Date(fromYear, 0)}
          endMonth={new Date(toYear, 11)}
          selected={selected}
          defaultMonth={selected}
          onSelect={(d) => {
            const iso = d ? dateToIso(d) : null;
            onValueChange(iso);
            setText(iso ? toInputTanggal(iso) : "");
            setOpen(false);
          }}
          components={{
            Chevron: ({ orientation }) =>
              orientation === "left" ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />,
          }}
          classNames={{
            root: "text-body",
            months: "relative",
            month_caption: "flex h-8 items-center pr-16",
            caption_label: "hidden",
            dropdowns: "flex items-center gap-1.5",
            dropdown_root: "relative",
            dropdown:
              "h-8 rounded-[6px] border border-border bg-surface px-1.5 text-body text-foreground outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus-ring",
            nav: "absolute top-0 right-0 flex gap-1",
            button_previous:
              "flex size-8 items-center justify-center rounded-[6px] text-muted-foreground hover:bg-surface-hover disabled:opacity-40",
            button_next:
              "flex size-8 items-center justify-center rounded-[6px] text-muted-foreground hover:bg-surface-hover disabled:opacity-40",
            month_grid: "mt-2 border-collapse",
            weekday: "size-9 text-caption font-medium text-muted-foreground",
            day: "p-0 text-center",
            day_button:
              "size-9 rounded-[6px] tabular hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus-ring",
            selected: "[&>button]:bg-primary-fill [&>button]:text-primary-on [&>button]:hover:bg-primary-hover",
            today: "[&>button]:font-semibold [&>button]:text-primary-text",
            outside: "text-muted-foreground opacity-50",
            disabled: "opacity-40",
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
