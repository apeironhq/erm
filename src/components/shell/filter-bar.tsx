"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { DateInput } from "@/components/ui/date-input";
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
  /** Pilihan "rentang" memunculkan dua kolom tanggal (parameter dari dan sampai). */
  rentang?: { dari: string | null; sampai: string | null };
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
      {pilihan.map((p) =>
        p.rentang ? (
          <PilihPeriode key={p.param} p={p} rentang={p.rentang} navigasi={navigasi} />
        ) : (
          <Select
            key={p.param}
            aria-label={p.label}
            value={p.nilai}
            onValueChange={(v) => navigasi({ [p.param]: v === p.bawaan ? "" : v })}
            options={p.opsi}
            className={p.lebar ?? "w-44"}
          />
        ),
      )}
      <span aria-live="polite" className="sr-only">
        {pending ? "Memuat…" : ""}
      </span>
    </div>
  );
}

/**
 * Pilihan periode dengan rentang bebas. Memilih "rentang" belum mengubah daftar; daftar baru berubah
 * setelah salah satu tanggal diisi, sehingga tidak ada keadaan rentang tanpa tanggal di URL.
 */
function PilihPeriode({
  p,
  rentang,
  navigasi,
}: {
  p: Pilihan;
  rentang: { dari: string | null; sampai: string | null };
  navigasi: (patch: Record<string, string>) => void;
}) {
  const [terbuka, setTerbuka] = React.useState(p.nilai === "rentang");
  const [nilaiLalu, setNilaiLalu] = React.useState(p.nilai);
  if (p.nilai !== nilaiLalu) {
    setNilaiLalu(p.nilai);
    setTerbuka(p.nilai === "rentang");
  }
  const id = React.useId();
  const ubah = (dari: string | null, sampai: string | null) =>
    navigasi({ [p.param]: dari || sampai ? "rentang" : "", dari: dari ?? "", sampai: sampai ?? "" });

  return (
    <div className="flex flex-wrap items-center gap-2" data-pilih-periode="">
      <Select
        aria-label={p.label}
        value={terbuka ? "rentang" : p.nilai}
        onValueChange={(v) => {
          if (v === "rentang") {
            setTerbuka(true);
            return;
          }
          setTerbuka(false);
          navigasi({ [p.param]: v === p.bawaan ? "" : v, dari: "", sampai: "" });
        }}
        options={p.opsi}
        className={p.lebar ?? "w-44"}
      />
      {terbuka && (
        <div role="group" aria-label="Rentang tanggal" className="flex items-center gap-2" data-rentang-tanggal="">
          <label htmlFor={`${id}-dari`} className="sr-only">
            Dari tanggal
          </label>
          <DateInput
            id={`${id}-dari`}
            value={rentang.dari}
            onValueChange={(v) => ubah(v, rentang.sampai)}
            fromYear={2000}
            toYear={new Date().getFullYear() + 1}
            className="w-40"
          />
          <span aria-hidden className="text-muted-foreground">
            &ndash;
          </span>
          <label htmlFor={`${id}-sampai`} className="sr-only">
            Sampai tanggal
          </label>
          <DateInput
            id={`${id}-sampai`}
            value={rentang.sampai}
            onValueChange={(v) => ubah(rentang.dari, v)}
            fromYear={2000}
            toYear={new Date().getFullYear() + 1}
            className="w-40"
          />
        </div>
      )}
    </div>
  );
}
