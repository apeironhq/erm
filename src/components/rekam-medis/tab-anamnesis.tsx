"use client";

import { FlaskConical, PenLine, Pencil, Plus, Save, Star, Trash2 } from "lucide-react";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox, type ComboboxItem } from "@/components/ui/combobox";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useJagaIsian } from "@/components/ui/jaga-isian";
import { toast } from "@/components/ui/toast";
import { kunciDiagnosis, POLA_KODE_DIAGNOSIS } from "@/lib/schemas/pemeriksaan";
import { Textarea } from "@/components/ui/textarea";
import type { DataWorkspace, DiagnosisItem, IsiWorkspace } from "./tipe";

type Props = {
  isi: IsiWorkspace;
  ubah: (patch: Partial<IsiWorkspace> | ((lama: IsiWorkspace) => Partial<IsiWorkspace>)) => void;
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

  // Diagnosis manual ditambah dan diubah lewat dialog, sama seperti tindakan. kunci null = tambah baru.
  const [dialogManual, setDialogManual] = React.useState<{ kunci: string | null } | null>(null);
  const peranBaru = () => (isi.diagnosis.some((d) => d.peran === "UTAMA") ? "SEKUNDER" : "UTAMA");
  const sudahAda = (d: { icdId: number | null; kode: string | null; nama: string }, kecuali?: string) => {
    const k = kunciDiagnosis(d);
    return isi.diagnosis.some(
      (x) => x.kunci !== kecuali && (kunciDiagnosis(x) === k || (!!d.kode && x.kode === d.kode)),
    );
  };

  const tambah = (value: string | null, item: ComboboxItem | null) => {
    if (!value || !item) return;
    const id = Number(value);
    const [kode, ...nama] = item.label.split(" — ");
    const baru: DiagnosisItem = { kunci: `ref:${id}`, icdId: id, kode, nama: nama.join(" — "), peran: peranBaru() };
    if (sudahAda(baru)) return;
    ubah({ diagnosis: [...isi.diagnosis, baru] });
  };

  /** Mengembalikan pesan galat, atau null bila diagnosis manual berhasil disimpan. */
  const simpanManual = (kunci: string | null, kode: string | null, nama: string): string | null => {
    if (sudahAda({ icdId: null, kode, nama }, kunci ?? undefined)) return "Diagnosis ini sudah ada di daftar";
    if (kunci) {
      ubah({ diagnosis: isi.diagnosis.map((d) => (d.kunci === kunci ? { ...d, kode, nama } : d)) });
    } else {
      const baru: DiagnosisItem = {
        kunci: `manual:${crypto.randomUUID()}`,
        icdId: null,
        kode,
        nama,
        peran: peranBaru(),
      };
      ubah({ diagnosis: [...isi.diagnosis, baru] });
    }
    setDialogManual(null);
    return null;
  };
  const sedangDiubah = dialogManual?.kunci ? isi.diagnosis.find((d) => d.kunci === dialogManual.kunci) : undefined;

  const jadikanUtama = (kunci: string) =>
    ubah({ diagnosis: isi.diagnosis.map((d) => ({ ...d, peran: d.kunci === kunci ? "UTAMA" : "SEKUNDER" })) });

  const hapus = (kunci: string) => {
    const posisi = isi.diagnosis.findIndex((d) => d.kunci === kunci);
    if (posisi < 0) return;
    const dihapus = isi.diagnosis[posisi];
    ubah((lama) => {
      const sisa = lama.diagnosis.filter((d) => d.kunci !== kunci);
      if (sisa.length && !sisa.some((d) => d.peran === "UTAMA")) sisa[0] = { ...sisa[0], peran: "UTAMA" };
      return { diagnosis: sisa };
    });
    toast(`Diagnosis ${dihapus.kode ?? dihapus.nama} dihapus`, {
      duration: 8000,
      action: {
        label: "Urungkan",
        onClick: () =>
          ubah((lama) => {
            if (lama.diagnosis.some((d) => d.kunci === kunci)) return {};
            // Diagnosis utama yang dikembalikan menjadi utama lagi; yang lain kembali sekunder.
            const d = lama.diagnosis.map((x) => (dihapus.peran === "UTAMA" ? { ...x, peran: "SEKUNDER" as const } : x));
            d.splice(Math.min(posisi, d.length), 0, dihapus);
            return { diagnosis: d };
          }),
      },
    });
  };
  const jagaManual = useJagaIsian(
    () => setDialogManual(null),
    "Isian diagnosis akan hilang jika popup ditutup sekarang.",
  );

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
            {!readOnly && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="ml-auto"
                onClick={() => setDialogManual({ kunci: null })}
              >
                <PenLine /> Tulis diagnosis manual
              </Button>
            )}
          </div>
          {!sumberIcd ? (
            <Alert tone="info" title="Daftar diagnosis belum tersedia">
              Tulis diagnosis secara manual, atau impor daftar diagnosis di Data Master → Diagnosis agar kode dan nama
              bisa dicari.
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
                  Sumber: {sumberIcd.nama} · versi {sumberIcd.versi}. Tidak ada di daftar? Pilih Tulis diagnosis manual.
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
            <ol
              data-daftar-diagnosis
              className="flex flex-col divide-y divide-border rounded-panel border border-border bg-surface"
            >
              {isi.diagnosis.map((d) => (
                <li key={d.kunci} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                  <span className="w-20 font-mono font-medium">{d.kode ?? "—"}</span>
                  <span className="min-w-0 flex-1">{d.nama}</span>
                  {d.icdId === null && <Badge>Manual</Badge>}
                  {d.peran === "UTAMA" ? <Badge tone="accent">Utama</Badge> : <Badge>Sekunder</Badge>}
                  {!readOnly && (
                    <span className="flex gap-1">
                      {d.icdId === null && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Ubah diagnosis ${d.kode ?? d.nama}`}
                          onClick={() => setDialogManual({ kunci: d.kunci })}
                        >
                          <Pencil />
                        </Button>
                      )}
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
          <Dialog open={!!dialogManual} onOpenChange={(o) => !o && jagaManual.mintaTutup()}>
            <DialogContent size="md">
              {dialogManual && (
                <IsiDialogDiagnosisManual
                  edit={!!dialogManual.kunci}
                  awal={sedangDiubah ? { kode: sedangDiubah.kode ?? "", nama: sedangDiubah.nama } : undefined}
                  onSimpan={(kode, nama) => simpanManual(dialogManual.kunci, kode, nama)}
                  onKotor={jagaManual.tandaiKotor}
                />
              )}
            </DialogContent>
          </Dialog>
          {jagaManual.konfirmasi}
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

function IsiDialogDiagnosisManual({
  edit,
  awal,
  onSimpan,
  onKotor,
}: {
  edit: boolean;
  awal?: { kode: string; nama: string };
  onSimpan: (kode: string | null, nama: string) => string | null;
  onKotor: (kotor: boolean) => void;
}) {
  const [mula] = React.useState(() => ({ nama: awal?.nama ?? "", kode: awal?.kode ?? "" }));
  const [nama, setNama] = React.useState(mula.nama);
  const [kode, setKode] = React.useState(mula.kode);
  React.useEffect(() => {
    onKotor(nama !== mula.nama || kode !== mula.kode);
    return () => onKotor(false);
  }, [nama, kode, mula, onKotor]);
  const [err, setErr] = React.useState<{ nama?: string; kode?: string }>({});

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const n = nama.trim().replace(/\s+/g, " ");
        const k = kode.trim().toUpperCase() || null;
        if (!n) return setErr({ nama: "Nama diagnosis wajib diisi" });
        if (k && !POLA_KODE_DIAGNOSIS.test(k))
          return setErr({ kode: "Kode hanya huruf, angka, titik, atau tanda hubung" });
        const galat = onSimpan(k, n);
        if (galat) setErr({ nama: galat });
      }}
      className="flex min-h-0 flex-col"
      data-diagnosis-manual
    >
      <DialogHeader className="flex-row items-center gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-primary-fill text-primary-on">
          <PenLine aria-hidden className="size-6" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <DialogTitle className="text-section">
            {edit ? "Ubah diagnosis manual" : "Tulis diagnosis manual"}
          </DialogTitle>
          <DialogDescription>Tersimpan di rekam medis, tetapi tidak dikirim ke SATUSEHAT.</DialogDescription>
        </div>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-4">
        <Field id="nama-diagnosis-manual" label="Nama diagnosis" required error={err.nama}>
          {(a) => (
            <Input
              {...a}
              autoFocus
              value={nama}
              maxLength={300}
              onChange={(e) => {
                setNama(e.target.value);
                setErr({});
              }}
            />
          )}
        </Field>
        <Field id="kode-diagnosis-manual" label="Kode" optional error={err.kode}>
          {(a) => (
            <Input
              {...a}
              value={kode}
              maxLength={20}
              placeholder="—"
              className="max-w-48 font-mono uppercase"
              onChange={(e) => {
                setKode(e.target.value);
                setErr({});
              }}
            />
          )}
        </Field>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Batal
          </Button>
        </DialogClose>
        <Button type="submit" variant="primary">
          {edit ? <Save /> : <Plus />} {edit ? "Simpan" : "Tambah diagnosis"}
        </Button>
      </DialogFooter>
    </form>
  );
}
