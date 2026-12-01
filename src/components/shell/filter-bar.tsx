"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { fieldBase } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";

export const FOKUS_CARI = "bd:fokus-cari";

type Pilihan = {
  param: string;
  nilai: string;
  bawaan: string;
  opsi: { value: string; label: string }[];
  label: string;
  lebar?: string;
};

type Props = {
  q: string;
  placeholder: string;
  labelCari: string;
  pilihan?: Pilihan[];
  fokus?: boolean;
  dengarShortcut?: boolean;
  sembunyikanCari?: boolean;
};

export function FilterBar({
  q,
  placeholder,
  labelCari,
  pilihan = [],
  fokus = false,
  dengarShortcut = false,
  sembunyikanCari = false,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [teks, setTeks] = React.useState(q);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [pending, start] = React.useTransition();

  const navigasi = React.useCallback(
    (patch: Record<string, string>) => {
      const p = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v) p.set(k, v);
        else p.delete(k);
      }
      p.delete("setelah");
      p.delete("sebelum");
      p.delete("cari");
      start(() => router.replace(`${pathname}${p.size ? `?${p}` : ""}`));
    },
    [params, pathname, router],
  );

  React.useEffect(() => {
    if (teks.trim() === q) return;
    const t = setTimeout(() => navigasi({ q: teks.trim() }), 300);
    return () => clearTimeout(t);
  }, [teks, q, navigasi]);

  React.useEffect(() => {
    const fokuskan = () => {
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    if (fokus) fokuskan();
    if (!dengarShortcut) return;
    window.addEventListener(FOKUS_CARI, fokuskan);
    return () => window.removeEventListener(FOKUS_CARI, fokuskan);
  }, [fokus, dengarShortcut]);

  return (
    <div className="flex flex-wrap items-center gap-3 pb-4">
      <div className={cn("relative min-w-64 flex-1", sembunyikanCari && "hidden")}>
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-[18px] -translate-y-1/2 text-muted-foreground"
        />
        <input
          ref={inputRef}
          type="search"
          role="searchbox"
          aria-label={labelCari}
          placeholder={placeholder}
          value={teks}
          onChange={(e) => setTeks(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && teks) {
              e.preventDefault();
              setTeks("");
            }
          }}
          className={cn(fieldBase, "h-11 pr-10 pl-10 [&::-webkit-search-cancel-button]:hidden")}
        />
        {teks && (
          <button
            type="button"
            aria-label="Hapus pencarian"
            onClick={() => {
              setTeks("");
              inputRef.current?.focus();
            }}
            className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-[6px] text-muted-foreground hover:bg-surface-hover"
          >
            <X aria-hidden className="size-3.5" />
          </button>
        )}
      </div>
      {pilihan.map((p) => (
        <Select
          key={p.param}
          aria-label={p.label}
          value={p.nilai}
          onValueChange={(v) => navigasi({ [p.param]: v === p.bawaan ? "" : v })}
          options={p.opsi}
          className={p.lebar ?? "w-44"}
        />
      ))}
      <span aria-live="polite" className="sr-only">
        {pending ? "Memuat…" : ""}
      </span>
    </div>
  );
}
