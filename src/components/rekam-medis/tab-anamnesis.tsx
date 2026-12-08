"use client";

import { FlaskConical, PenLine, Plus, Star, Trash2 } from "lucide-react";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox, type ComboboxItem } from "@/components/ui/combobox";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { kunciDiagnosis, POLA_KODE_DIAGNOSIS } from "@/lib/schemas/pemeriksaan";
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

  const [manual, setManual] = React.useState<{ kode: string; nama: string; galat: string | null } | null>(null);
  const peranBaru = () => (isi.diagnosis.some((d) => d.peran === "UTAMA") ? "SEKUNDER" : "UTAMA");
  const sudahAda = (d: { icdId: number | null; kode: string | null; nama: string }) => {
    const k = kunciDiagnosis(d);
    return isi.diagnosis.some((x) => kunciDiagnosis(x) === k || (!!d.kode && x.kode === d.kode));
  };

  const tambah = (value: string | null, item: ComboboxItem | null) => {
    if (!value || !item) return;
    const id = Number(value);
    const [kode, ...nama] = item.label.split(" — ");
    const baru: DiagnosisItem = { kunci: `ref:${id}`, icdId: id, kode, nama: nama.join(" — "), peran: peranBaru() };
    if (sudahAda(baru)) return;
    ubah({ diagnosis: [...isi.diagnosis, baru] });
  };

  const tambahManual = () => {
    if (!manual) return;
    const nama = manual.nama.trim().replace(/\s+/g, " ");
    const kode = manual.kode.trim().toUpperCase() || null;
    if (!nama) return setManual({ ...manual, galat: "Nama diagnosis wajib diisi" });
    if (kode && !POLA_KODE_DIAGNOSIS.test(kode))
      return setManual({ ...manual, galat: "Kode hanya huruf, angka, titik, atau tanda hubung" });
    const baru: DiagnosisItem = { kunci: `manual:${crypto.randomUUID()}`, icdId: null, kode, nama, peran: peranBaru() };
    if (sudahAda(baru)) return setManual({ ...manual, galat: "Diagnosis ini sudah ada di daftar" });
    ubah({ diagnosis: [...isi.diagnosis, baru] });
    setManual(null);
  };

  const jadikanUtama = (kunci: string) =>
    ubah({ diagnosis: isi.diagnosis.map((d) => ({ ...d, peran: d.kunci === kunci ? "UTAMA" : "SEKUNDER" })) });

  const hapus = (kunci: string) => {
    const sisa = isi.diagnosis.filter((d) => d.kunci !== kunci);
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
              Diagnosis
            </h3>
            {sumberIcd?.sintetis && (
              <Badge tone="warning">
                <FlaskConical aria-hidden /> Data sintetis — bukan daftar resmi
              </Badge>
            )}
          </div>
          {!sumberIcd ? (
            <Alert tone="info" title="Daftar diagnosis belum tersedia">
              Diagnosis bisa ditulis manual. Impor daftar diagnosis di Data Master → Diagnosis agar kode dan nama bisa
              dicari.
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
          {!readOnly &&
            (manual ? (
              <div
                className="flex flex-col gap-3 rounded-field border border-border bg-surface-subtle p-4"
                data-diagnosis-manual
              >
                <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
                  <Field id="nama-diagnosis-manual" label="Nama diagnosis" error={manual.galat ?? undefined}>
                    {(a) => (
                      <Input
                        {...a}
                        autoFocus
                        value={manual.nama}
                        maxLength={300}
                        onChange={(e) => setManual({ ...manual, nama: e.target.value, galat: null })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            tambahManual();
                          }
                        }}
                      />
                    )}
                  </Field>
                  <Field id="kode-diagnosis-manual" label="Kode" optional>
                    {(a) => (
                      <Input
                        {...a}
                        value={manual.kode}
                        maxLength={20}
                        className="font-mono uppercase"
                        onChange={(e) => setManual({ ...manual, kode: e.target.value, galat: null })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            tambahManual();
                          }
                        }}
                      />
                    )}
                  </Field>
                </div>
                <p className="text-caption text-muted-foreground">
                  Diagnosis manual tersimpan di rekam medis tetapi tidak dikirim ke SATUSEHAT.
                </p>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setManual(null)}>
                    Batal
                  </Button>
                  <Button type="button" variant="primary" size="sm" onClick={tambahManual}>
                    <Plus /> Tambah diagnosis
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="self-start"
                onClick={() => setManual({ kode: "", nama: "", galat: null })}
              >
                <PenLine /> {sumberIcd ? "Tidak ada di daftar? Tulis manual" : "Tulis diagnosis manual"}
              </Button>
            ))}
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
                <li key={d.kunci} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                  <span className="w-20 font-mono font-medium">{d.kode ?? "—"}</span>
                  <span className="min-w-0 flex-1">{d.nama}</span>
                  {d.icdId === null && <Badge>Manual</Badge>}
                  {d.peran === "UTAMA" ? <Badge tone="accent">Utama</Badge> : <Badge>Sekunder</Badge>}
                  {!readOnly && (
                    <span className="flex gap-1">
                      {d.peran !== "UTAMA" && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => jadikanUtama(d.kunci)}>
                          <Star /> Jadikan utama
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Hapus diagnosis ${d.kode ?? d.nama}`}
                        onClick={() => hapus(d.kunci)}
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
