"use client";

import { History, Pencil, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import {
  labelPermukaan,
  LABEL_STATUS_GIGI,
  PERMUKAAN,
  type KodePermukaan,
  type KodePermukaanTemuan,
  type StatusGigi,
} from "@/lib/odontogram";
import type { KondisiGigi, TemuanGigi } from "@/server/pemeriksaan/odontogram";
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
  onTambah: (input: { permukaan: KodePermukaanTemuan; kondisiId: number; catatan: string }) => Promise<boolean>;
  onHapus: (id: string) => void;
  onUbahCatatan: (id: string, catatan: string) => Promise<boolean>;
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
  const cakupan = permukaan ? "PERMUKAAN" : "GIGI";
  const pilihanKondisi = kamus.filter((k) => k.aktif && k.cakupan === cakupan);
  const [kondisiId, setKondisiId] = React.useState<string>("");
  const [catatan, setCatatan] = React.useState("");
  const kondisiValid = pilihanKondisi.some((k) => String(k.id) === kondisiId) ? kondisiId : "";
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
        <h3 id="judul-panel-gigi" className="text-panel font-semibold" aria-live="polite">
          Gigi {fdi} — permukaan terpilih: {permukaan ? labelPermukaan(fdi, permukaan) : "seluruh gigi"}
        </h3>
        <p className="text-caption text-muted-foreground">Status: {LABEL_STATUS_GIGI[status]}</p>
      </div>

      {!readOnly && (
        <div className="flex flex-col gap-2">
          <span className="text-caption font-medium text-muted-foreground">Status gigi</span>
          <div
            role="radiogroup"
            aria-label="Status gigi"
            className="grid grid-cols-3 gap-1 rounded-field bg-surface-subtle p-1"
          >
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
                    "min-h-8 rounded-[6px] px-1.5 py-1 text-caption leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-45",
                    status === s
                      ? "bg-surface font-medium text-foreground shadow-[0_0_0_1px_var(--border)]"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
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
              className={cn(
                "h-8 rounded-field border px-2.5 text-table transition-colors",
                permukaan === p
                  ? "border-primary bg-surface-selected font-medium text-primary-text"
                  : "border-border hover:bg-surface-hover",
              )}
            >
              {p ? labelPermukaan(fdi, p) : "Seluruh gigi"}
            </button>
          ))}
        </div>
      </div>

      {!readOnly && (
        <div className="flex flex-col gap-3 border-t border-border pt-4">
          {pilihanKondisi.length === 0 ? (
            <p className="text-body text-muted-foreground">
              {!kamus.some((k) => k.aktif)
                ? "Kamus kondisi gigi belum tersedia."
                : `Tidak ada kondisi untuk ${permukaan ? "permukaan" : "seluruh gigi"} di kamus. ${permukaan ? "Pilih “Seluruh gigi”" : "Pilih permukaan"} untuk kondisi lain.`}
            </p>
          ) : (
            <>
              <Field id="kondisi-gigi" label={`Kondisi ${permukaan ? "permukaan" : "seluruh gigi"}`}>
                {(a) => (
                  <Select
                    {...a}
                    value={kondisiValid || undefined}
                    onValueChange={setKondisiId}
                    placeholder="Pilih kondisi"
                    options={pilihanKondisi.map((k) => ({ value: String(k.id), label: `${k.singkatan} — ${k.nama}` }))}
                  />
                )}
              </Field>
              <Field id="catatan-temuan" label="Catatan" optional>
                {(a) => <Input {...a} value={catatan} maxLength={500} onChange={(e) => setCatatan(e.target.value)} />}
              </Field>
              <div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={sibuk}
                  disabled={!kondisiValid}
                  onClick={async () => {
                    const ok = await onTambah({
                      permukaan: permukaan ?? "UTUH",
                      kondisiId: Number(kondisiValid),
                      catatan,
                    });
                    if (ok) {
                      setCatatan("");
                      setKondisiId("");
                    }
                  }}
                >
                  <Plus /> Tambah temuan
                </Button>
              </div>
            </>
          )}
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
  onUbahCatatan: (id: string, catatan: string) => Promise<boolean>;
}) {
  const [edit, setEdit] = React.useState<string | null>(null);
  return (
    <li className="flex items-start gap-2.5 rounded-field border border-border p-2.5">
      {k && <ContohSimbol simbol={k.simbol} warna={k.warna} cakupan={k.cakupan} />}
      <div className="min-w-0 flex-1 text-body">
        <p className="font-medium">{t.kondisiNama}</p>
        <p className="text-caption text-muted-foreground">{labelPermukaan(fdi, t.permukaan)}</p>
        {edit === null ? (
          t.catatan && <p className="mt-0.5 text-caption">{t.catatan}</p>
        ) : (
          <div className="mt-1.5 flex items-center gap-1.5">
            <Input
              aria-label={`Catatan temuan ${t.kondisiNama}`}
              value={edit}
              maxLength={500}
              autoFocus
              onChange={(e) => setEdit(e.target.value)}
              className="h-8"
            />
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={sibuk}
              onClick={async () => {
                if (await onUbahCatatan(t.id, edit)) setEdit(null);
              }}
            >
              Simpan
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>
              Batal
            </Button>
          </div>
        )}
        {t.dariBaseline && (
          <Badge tone="info" className="mt-1">
            <History aria-hidden /> Dari kunjungan sebelumnya
          </Badge>
        )}
      </div>
      {!readOnly && edit === null && (
        <div className="flex">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={sibuk}
            aria-label={`Ubah catatan temuan ${t.kondisiNama} pada gigi ${fdi}`}
            onClick={() => setEdit(t.catatan ?? "")}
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
