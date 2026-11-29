"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { fieldBase } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";

const STATUS = [
  { value: "aktif", label: "Pasien aktif" },
  { value: "nonaktif", label: "Nonaktif" },
  { value: "semua", label: "Semua pasien" },
];

export const FOKUS_CARI = "bd:fokus-cari";

export function ToolbarPasien({ q, status, fokus }: { q: string; status: string; fokus: boolean }) {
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
    window.addEventListener(FOKUS_CARI, fokuskan);
    return () => window.removeEventListener(FOKUS_CARI, fokuskan);
  }, [fokus]);

  return (
    <div className="flex flex-wrap items-center gap-3 pb-4">
      <div className="relative min-w-64 flex-1">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <input
          ref={inputRef}
          type="search"
          role="searchbox"
          aria-label="Cari pasien"
          placeholder="Cari nama, nomor RM, atau NIK (16 digit)"
          value={teks}
          onChange={(e) => setTeks(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && teks) {
              e.preventDefault();
              setTeks("");
            }
          }}
          className={cn(fieldBase, "h-9 pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden")}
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
      <Select
        value={status}
        onValueChange={(v) => navigasi({ status: v === "aktif" ? "" : v })}
        options={STATUS}
        className="w-44"
        aria-describedby={undefined}
      />
      <span aria-live="polite" className="sr-only">
        {pending ? "Mencari…" : ""}
      </span>
    </div>
  );
}
