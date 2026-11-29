"use client";

import { RadioGroup as RadioPrimitive } from "radix-ui";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";
import { LABEL_STATUS_INFO, STATUS_INFO, type StatusInfo } from "@/lib/schemas/pasien";

type Props = {
  id: string;
  label: string;
  status: StatusInfo;
  teks: string;
  onStatus: (s: StatusInfo) => void;
  onTeks: (t: string) => void;
  placeholder: string;
  error?: string;
};

export function StatusInfoField({ id, label, status, teks, onStatus, onTeks, placeholder, error }: Props) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-body font-medium">
        {label}
        <span className="ml-0.5 text-danger" aria-hidden>
          *
        </span>
      </legend>
      <RadioPrimitive.Root
        value={status}
        onValueChange={(v) => onStatus(v as StatusInfo)}
        aria-label={label}
        className="flex flex-wrap gap-2"
      >
        {STATUS_INFO.map((s) => (
          <RadioPrimitive.Item
            key={s}
            value={s}
            id={`${id}-${s}`}
            className={cn(
              "flex h-9 items-center gap-2 rounded-field border border-border bg-surface px-3 text-body transition-colors",
              "hover:bg-surface-hover data-[state=checked]:border-primary data-[state=checked]:bg-surface-selected data-[state=checked]:font-medium",
            )}
          >
            <span className="flex size-4 items-center justify-center rounded-full border border-control-border">
              <RadioPrimitive.Indicator className="size-2 rounded-full bg-primary-fill" />
            </span>
            {LABEL_STATUS_INFO[s]}
          </RadioPrimitive.Item>
        ))}
      </RadioPrimitive.Root>
      {status === "ADA" && (
        <>
          <Textarea
            id={id}
            aria-label={`${label}: rincian`}
            aria-invalid={error ? true : undefined}
            value={teks}
            onChange={(e) => onTeks(e.target.value)}
            placeholder={placeholder}
            rows={2}
          />
          {error && <p className="text-caption font-medium text-danger">{error}</p>}
        </>
      )}
    </fieldset>
  );
}
