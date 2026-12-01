"use client";

import { RadioGroup as RadioPrimitive } from "radix-ui";
import { Textarea } from "@/components/ui/textarea";
import { pilihan, pilihanRadix, titikRadio } from "@/components/ui/pilihan";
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
              "group flex h-9 items-center gap-2 rounded-full px-3.5 text-body data-[state=checked]:font-medium",
              pilihan,
              pilihanRadix,
            )}
          >
            <span className={cn(titikRadio, "border-primary/35 group-data-[state=checked]:border-primary")}>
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
