"use client";

import { FlaskConical, Star, Trash2 } from "lucide-react";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox, type ComboboxItem } from "@/components/ui/combobox";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import type { DataWorkspace, DiagnosisItem, IsiWorkspace } from "./tipe";

type Props = {
  isi: IsiWorkspace;
  ubah: (patch: Partial<IsiWorkspace>) => void;
  sumberIcd: DataWorkspace["sumberIcd"];
  readOnly: boolean;
  error?: Record<string, string>;
};

function useCariIcd() {
  const [items, setItems] = React.useState<ComboboxItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const urutan = React.useRef(0);
  const cari = React.useCallback((q: string) => {
    const nomor = ++urutan.current;
    if (!q.trim()) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    void fetch(`/api/icd10?q=${encodeURIComponent(q)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((b: { data: { id: number; kode: string; nama: string }[] }) => {
        if (nomor !== urutan.current) return;
        setItems(b.data.map((d) => ({ value: String(d.id), label: `${d.kode} — ${d.nama}` })));
      })
      .catch(() => {
        if (nomor === urutan.current) setItems([]);
      })
      .finally(() => {
        if (nomor === urutan.current) setLoading(false);
      });
  }, []);
  return { items, loading, cari };
}

export function TabAnamnesis({ isi, ubah, sumberIcd, readOnly, error }: Props) {
  const icd = useCariIcd();

  const tambah = (value: string | null, item: ComboboxItem | null) => {
    if (!value || !item) return;
    const id = Number(value);
    if (isi.diagnosis.some((d) => d.icdId === id)) return;
    const [kode, ...nama] = item.label.split(" — ");
    const baru: DiagnosisItem = {
      icdId: id,
      kode,
      nama: nama.join(" — "),
      peran: isi.diagnosis.some((d) => d.peran === "UTAMA") ? "SEKUNDER" : "UTAMA",
    };
    ubah({ diagnosis: [...isi.diagnosis, baru] });
  };

  const jadikanUtama = (id: number) =>
    ubah({ diagnosis: isi.diagnosis.map((d) => ({ ...d, peran: d.icdId === id ? "UTAMA" : "SEKUNDER" })) });

  const hapus = (id: number) => {
    const sisa = isi.diagnosis.filter((d) => d.icdId !== id);
    if (sisa.length && !sisa.some((d) => d.peran === "UTAMA")) sisa[0] = { ...sisa[0], peran: "UTAMA" };
    ubah({ diagnosis: sisa });
  };

  return (
    <div className="bertahap flex flex-col gap-5">
      <section aria-labelledby="judul-catatan-klinis" className="rounded-panel border border-border bg-surface p-6">
        <h3 id="judul-catatan-klinis" className="mb-4 text-panel font-semibold">
          Catatan klinis
        </h3>
        <div className="grid gap-6 xl:grid-cols-2">
          <Field id="subjektif" label="Subjektif" hint="Keluhan dan informasi yang disampaikan pasien.">
            {(a) => (
              <Textarea
                {...a}
                rows={6}
                readOnly={readOnly}
                value={isi.subjektif}
                onChange={(e) => ubah({ subjektif: e.target.value })}
              />
            )}
          </Field>
          <Field id="objektif" label="Objektif" hint="Temuan pemeriksaan yang dicatat dokter.">
            {(a) => (
              <Textarea
                {...a}
                rows={6}
                readOnly={readOnly}
                value={isi.objektif}
                onChange={(e) => ubah({ objektif: e.target.value })}
              />
            )}
          </Field>
        </div>
      </section>

      <div className="grid items-stretch gap-5 xl:grid-cols-2">
        <section
          aria-labelledby="judul-diagnosis"
          className="flex flex-col gap-3 rounded-panel border border-border bg-surface p-6"
        >
          <div className="flex flex-wrap items-center gap-2">
            <h3 id="judul-diagnosis" className="text-panel font-semibold">
              Diagnosis (ICD-10)
            </h3>
            {sumberIcd?.sintetis && (
              <Badge tone="warning">
                <FlaskConical aria-hidden /> Data sintetis — bukan ICD-10 resmi
              </Badge>
            )}
          </div>
          {!sumberIcd ? (
            <Alert tone="info" title="Daftar diagnosis belum tersedia">
              Diagnosis dapat dipilih setelah daftar diagnosis resmi diimpor melalui Data Master → Diagnosis. Diagnosis
              tidak diketik bebas agar kode tetap berasal dari sumber yang sah.
            </Alert>
          ) : (
            !readOnly && (
              <div>
                <Combobox
                  id="cari-diagnosis"
                  aria-describedby={error?.diagnosis ? "diagnosis-error" : undefined}
                  value={null}
                  onValueChange={tambah}
                  items={icd.items}
                  loading={icd.loading}
                  onSearch={icd.cari}
                  placeholder="Tambah diagnosis: cari kode atau nama"
                  searchPlaceholder="Ketik kode atau nama diagnosis…"
                  emptyText="Tidak ada kode yang cocok."
                />
                <p className="mt-1.5 text-caption text-muted-foreground">
                  Sumber: {sumberIcd.nama} · versi {sumberIcd.versi}. Diagnosis ditentukan dokter, tidak dipilih
                  otomatis.
                </p>
              </div>
            )
          )}
          {error?.diagnosis && (
            <p id="diagnosis-error" className="text-caption font-medium text-danger">
              {error.diagnosis}
            </p>
          )}
          {isi.diagnosis.length === 0 ? (
            <p className="text-body text-muted-foreground">Belum ada diagnosis.</p>
          ) : (
            <ol className="flex flex-col divide-y divide-border rounded-panel border border-border bg-surface">
              {isi.diagnosis.map((d) => (
                <li key={d.icdId} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                  <span className="w-20 font-mono font-medium">{d.kode}</span>
                  <span className="min-w-0 flex-1">{d.nama}</span>
                  {d.peran === "UTAMA" ? <Badge tone="accent">Utama</Badge> : <Badge>Sekunder</Badge>}
                  {!readOnly && (
                    <span className="flex gap-1">
                      {d.peran !== "UTAMA" && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => jadikanUtama(d.icdId)}>
                          <Star /> Jadikan utama
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Hapus diagnosis ${d.kode}`}
                        onClick={() => hapus(d.icdId)}
                      >
                        <Trash2 />
                      </Button>
                    </span>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="flex flex-col rounded-panel border border-border bg-surface p-6">
          <Field
            id="rencanaPerawatan"
            label="Rencana perawatan"
            hint="Rencana penanganan. Rencana belum berarti tindakan sudah dilakukan."
          >
            {(a) => (
              <Textarea
                {...a}
                rows={7}
                readOnly={readOnly}
                value={isi.rencanaPerawatan}
                onChange={(e) => ubah({ rencanaPerawatan: e.target.value })}
              />
            )}
          </Field>
        </section>
      </div>
    </div>
  );
}
