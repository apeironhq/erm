"use client";

import { History, Pencil, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { pilihan, pilihanAktif, titikRadio, wadah } from "@/components/ui/pilihan";
import { cn } from "@/lib/cn";
import { labelPermukaan, LABEL_STATUS_GIGI, PERMUKAAN, type KodePermukaan, type StatusGigi } from "@/lib/odontogram";
import type { KondisiGigi, TemuanGigi } from "@/server/pemeriksaan/odontogram";
import { GambarGigi, KepalaGigi } from "./detail-gigi";
import { ContohSimbol } from "./visual";

type Props = {
  fdi: number;
  permukaan: KodePermukaan | null;
  status: StatusGigi;
  temuan: TemuanGigi[];
  kamus: KondisiGigi[];
  readOnly: boolean;
  sibuk: boolean;
  onPermukaan: (p: KodePermukaan | null) => void;
  onStatus: (s: StatusGigi) => void;
  onTambah: () => void;
  onHapus: (id: string) => void;
  onUbahCatatan: (t: TemuanGigi) => void;
};

const STATUS: StatusGigi[] = ["BELUM_DIPERIKSA", "NORMAL", "ADA_TEMUAN"];

export function PanelGigi({
  fdi,
  permukaan,
  status,
  temuan,
  kamus,
  readOnly,
  sibuk,
  onPermukaan,
  onStatus,
  onTambah,
  onHapus,
  onUbahCatatan,
}: Props) {
  const peta = new Map(kamus.map((k) => [k.id, k]));

  const alasanStatus = (s: StatusGigi) => {
    if (s === "NORMAL" && temuan.length) return "Hapus temuan terlebih dahulu";
    if (s === "ADA_TEMUAN" && !temuan.length) return "Tambahkan temuan untuk status ini";
    return undefined;
  };

  return (
    <section
      aria-labelledby="judul-panel-gigi"
      className="flex flex-col gap-5 rounded-panel border border-border bg-surface p-4"
    >
      <div>
        <h3 id="judul-panel-gigi" className="text-caption font-medium text-muted-foreground" aria-live="polite">
          Gigi {fdi} — permukaan terpilih: {permukaan ? labelPermukaan(fdi, permukaan) : "seluruh gigi"}
        </h3>
        <div className="muncul mt-3 flex items-center gap-4" key={fdi}>
          <div className="flex h-32 w-24 shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-field-line bg-[linear-gradient(180deg,var(--surface-selected),var(--surface))] p-3">
            <GambarGigi fdi={fdi} />
          </div>
          <KepalaGigi fdi={fdi} status={status} ringkas />
        </div>
      </div>

      {!readOnly && (
        <div className="flex flex-col gap-2">
          <span className="text-caption font-medium text-muted-foreground">Status gigi</span>
          <div role="radiogroup" aria-label="Status gigi" className="flex flex-col gap-1.5">
            {STATUS.map((s) => {
              const alasan = alasanStatus(s);
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={status === s}
                  disabled={sibuk || !!alasan}
                  title={alasan}
                  onClick={() => status !== s && onStatus(s)}
                  className={cn(
                    "flex h-11 items-center gap-3 rounded-field px-3.5 text-left text-body disabled:cursor-not-allowed disabled:opacity-45",
                    pilihan,
                    status === s && pilihanAktif,
                  )}
                >
                  <span aria-hidden className={cn(titikRadio, status === s ? "border-primary" : "border-primary/35")}>
                    {status === s && <span className="size-2 rounded-full bg-primary-fill" />}
                  </span>
                  {LABEL_STATUS_GIGI[s]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <span className="text-caption font-medium text-muted-foreground">Permukaan</span>
        <div role="radiogroup" aria-label="Permukaan gigi" className="flex flex-wrap gap-1">
          {[null, ...PERMUKAAN].map((p) => (
            <button
              key={p ?? "utuh"}
              type="button"
              role="radio"
              aria-checked={permukaan === p}
              onClick={() => onPermukaan(p)}
              className={cn("h-9 rounded-full px-3.5 text-table", pilihan, permukaan === p && pilihanAktif)}
            >
              {p ? labelPermukaan(fdi, p) : "Seluruh gigi"}
            </button>
          ))}
        </div>
      </div>

      {!readOnly && (
        <div className="border-t border-border pt-4">
          <Button
            type="button"
            variant="primary"
            className="w-full"
            disabled={sibuk || !kamus.some((k) => k.aktif)}
            onClick={onTambah}
          >
            <Plus /> Tambah temuan
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-2 border-t border-border pt-4">
        <span className="text-caption font-medium text-muted-foreground">Temuan pada gigi {fdi}</span>
        {temuan.length === 0 ? (
          <p className="text-body text-muted-foreground">Belum ada temuan.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {temuan.map((t) => (
              <ItemTemuan
                key={t.id}
                fdi={fdi}
                t={t}
                k={peta.get(t.kondisiId)}
                readOnly={readOnly}
                sibuk={sibuk}
                onHapus={onHapus}
                onUbahCatatan={onUbahCatatan}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function ItemTemuan({
  fdi,
  t,
  k,
  readOnly,
  sibuk,
  onHapus,
  onUbahCatatan,
}: {
  fdi: number;
  t: TemuanGigi;
  k: KondisiGigi | undefined;
  readOnly: boolean;
  sibuk: boolean;
  onHapus: (id: string) => void;
  onUbahCatatan: (t: TemuanGigi) => void;
}) {
  return (
    <li className={cn("flex items-start gap-2.5 rounded-field p-3", wadah)}>
      {k && <ContohSimbol simbol={k.simbol} warna={k.warna} cakupan={k.cakupan} />}
      <div className="min-w-0 flex-1 text-body">
        <p className="font-medium">{t.kondisiNama}</p>
        <p className="text-caption text-muted-foreground">{labelPermukaan(fdi, t.permukaan)}</p>
        {t.catatan && <p className="mt-0.5 text-caption">{t.catatan}</p>}
        {t.dariBaseline && (
          <Badge tone="info" className="mt-1">
            <History aria-hidden /> Dari kunjungan sebelumnya
          </Badge>
        )}
      </div>
      {!readOnly && (
        <div className="flex">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={sibuk}
            aria-label={`Ubah catatan temuan ${t.kondisiNama} pada gigi ${fdi}`}
            onClick={() => onUbahCatatan(t)}
          >
            <Pencil />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={sibuk}
            aria-label={`Hapus temuan ${t.kondisiNama} pada gigi ${fdi}`}
            onClick={() => onHapus(t.id)}
          >
            <Trash2 />
          </Button>
        </div>
      )}
    </li>
  );
}
