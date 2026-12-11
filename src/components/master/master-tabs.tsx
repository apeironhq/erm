"use client";

import {
  BookMarked,
  FileUp,
  History,
  Palette,
  Pencil,
  Plus,
  Search,
  Stethoscope,
  Users,
  type LucideIcon,
  Save,
} from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  aksiBuatKondisi,
  aksiImporMasterTindakan,
  aksiSimpanJenisPasien,
  aksiSimpanMasterTindakan,
  aksiUbahKondisi,
} from "@/app/(app)/master/actions";
import { ContohSimbol } from "@/components/odontogram/visual";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { FileInput } from "@/components/ui/file-input";
import { Input } from "@/components/ui/input";
import { RadioCards } from "@/components/ui/radio-group";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BarisRingkasan } from "@/components/ui/ringkasan";
import { KELAS_NADA, type Nada } from "@/components/ui/identitas";
import type { KolomIcd, PemetaanKolom } from "@/lib/icd-csv";
import {
  bacaTindakanCsv,
  kunciNamaTindakan,
  MAKS_BERKAS_TINDAKAN,
  type BarisTindakanCsv,
  type GalatTindakanCsv,
} from "@/lib/tindakan-csv";
import { toast } from "@/components/ui/toast";
import type { ActionState } from "@/lib/action-state";
import { cn } from "@/lib/cn";
import { formatAngka, formatRupiah, parseRupiah } from "@/lib/format";
import { LABEL_SIMBOL, LABEL_WARNA, SIMBOL_GIGI, SIMBOL_PERMUKAAN, WARNA_KONDISI } from "@/lib/schemas/master";
import { formatTanggal, type ZonaPraktik } from "@/lib/time";

export type DataMaster = {
  tindakan: {
    id: number;
    nama: string;
    kodeIcd9cm: string | null;
    memerlukanConsent: boolean;
    tarif: number | null;
    aktif: boolean;
    sintetis: boolean;
    dipakai: number;
  }[];
  kondisi: {
    id: number;
    kode: string;
    nama: string;
    cakupan: "GIGI" | "PERMUKAAN";
    simbol: string;
    warna: string;
    singkatan: string;
    aktif: boolean;
    sintetis: boolean;
    dipakai: number;
  }[];
  jenisPasien: { id: number; nama: string; aktif: boolean; dipakai: number }[];
  sumberIcd: {
    id: number;
    nama: string;
    versi: string;
    jumlahKode: number;
    checksum: string;
    sintetis: boolean;
    aktif: boolean;
    diimporAt: string;
    kolomTerbawa: string | null;
  }[];
};

function StatusAktif({ aktif }: { aktif: boolean }) {
  return aktif ? <Badge tone="success">Aktif</Badge> : <Badge tone="neutral">Nonaktif</Badge>;
}

function useSimpan() {
  const router = useRouter();
  const [sibuk, mulai] = React.useTransition();
  const [err, setErr] = React.useState<Record<string, string>>({});
  const jalankan = (fn: () => Promise<ActionState>, sukses: string, selesai: () => void) =>
    mulai(async () => {
      const r = await fn();
      if (r.ok) {
        toast.success(sukses);
        setErr({});
        selesai();
        router.refresh();
      } else {
        setErr(r.fieldErrors ?? {});
        toast.error(r.error ?? "Perubahan gagal disimpan");
      }
    });
  return { sibuk, err, setErr, jalankan };
}

function DialogForm({
  open,
  onOpenChange,
  judul,
  deskripsi,
  sibuk,
  onSimpan,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  judul: string;
  deskripsi?: string;
  sibuk: boolean;
  onSimpan: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSimpan();
          }}
        >
          <DialogHeader>
            <DialogTitle>{judul}</DialogTitle>
            {deskripsi && <DialogDescription>{deskripsi}</DialogDescription>}
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">{children}</DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Batal
              </Button>
            </DialogClose>
            <Button type="submit" variant="primary" loading={sibuk}>
              <Save aria-hidden /> Simpan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function KotakAktif({ id, aktif, onChange }: { id: string; aktif: boolean; onChange: (v: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-body">
      <input
        id={id}
        type="checkbox"
        checked={aktif}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 accent-[var(--primary-fill)]"
      />
      Aktif dan dapat dipilih
    </label>
  );
}

function JudulMaster({
  id,
  ikon: Ikon,
  nada,
  children,
}: {
  id: string;
  ikon: LucideIcon;
  nada: Nada;
  children: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className={cn("flex size-9 items-center justify-center rounded-[10px]", KELAS_NADA[nada])}>
        <Ikon aria-hidden className="size-[18px]" strokeWidth={1.8} />
      </span>
      <h2 id={id} className="text-panel font-semibold">
        {children}
      </h2>
    </div>
  );
}

function Ringkasan({ data }: { data: DataMaster }) {
  const aktif = data.sumberIcd.find((x) => x.aktif);
  const hitung = (d: { aktif: boolean }[]) => d.filter((x) => x.aktif).length;
  return (
    <BarisRingkasan
      item={[
        {
          label: "Kode diagnosis",
          nilai: aktif?.jumlahKode ?? 0,
          keterangan: aktif ? `${aktif.nama} · versi ${aktif.versi}` : "Belum diimpor",
          ikon: BookMarked,
          nada: "aqua",
          bagian: { nilai: aktif ? 1 : 0, total: Math.max(1, data.sumberIcd.length), label: "Sumber aktif" },
        },
        {
          label: "Tindakan",
          nilai: hitung(data.tindakan),
          keterangan: `${data.tindakan.length} tindakan tercatat`,
          ikon: Stethoscope,
          nada: "mint",
          bagian: { nilai: hitung(data.tindakan), total: data.tindakan.length, label: "Aktif" },
        },
        {
          label: "Kondisi gigi",
          nilai: hitung(data.kondisi),
          keterangan: `${data.kondisi.length} kondisi tercatat`,
          ikon: Palette,
          nada: "teal",
          bagian: { nilai: hitung(data.kondisi), total: data.kondisi.length, label: "Aktif" },
        },
        {
          label: "Jenis pasien",
          nilai: hitung(data.jenisPasien),
          keterangan: `${data.jenisPasien.length} jenis tercatat`,
          ikon: Users,
          nada: "teal",
          bagian: { nilai: hitung(data.jenisPasien), total: data.jenisPasien.length, label: "Aktif" },
        },
      ]}
    />
  );
}

export function MasterTabs({ data, zona, tabAwal }: { data: DataMaster; zona: ZonaPraktik; tabAwal: string }) {
  return (
    <>
      <Ringkasan data={data} />
      <Tabs defaultValue={tabAwal}>
        <TabsList aria-label="Jenis data master">
          <TabsTrigger value="icd10">
            <BookMarked aria-hidden /> Diagnosis
          </TabsTrigger>
          <TabsTrigger value="tindakan">
            <Stethoscope aria-hidden /> Tindakan
          </TabsTrigger>
          <TabsTrigger value="kondisi">
            <Palette aria-hidden /> Kondisi gigi
          </TabsTrigger>
          <TabsTrigger value="jenis-pasien">
            <Users aria-hidden /> Jenis pasien
          </TabsTrigger>
        </TabsList>
        <div className="pb-6">
          <TabsContent value="icd10">
            <TabIcd sumber={data.sumberIcd} zona={zona} />
          </TabsContent>
          <TabsContent value="tindakan">
            <TabTindakanMaster daftar={data.tindakan} />
          </TabsContent>
          <TabsContent value="kondisi">
            <TabKondisi daftar={data.kondisi} />
          </TabsContent>
          <TabsContent value="jenis-pasien">
            <TabJenisPasien daftar={data.jenisPasien} />
          </TabsContent>
        </div>
      </Tabs>
    </>
  );
}

function TabIcd({ sumber, zona }: { sumber: DataMaster["sumberIcd"]; zona: ZonaPraktik }) {
  const router = useRouter();
  const aktif = sumber.find((s) => s.aktif);
  const [q, setQ] = React.useState("");
  const [hasil, setHasil] = React.useState<{ id: number; kode: string; nama: string }[] | null>(null);
  const [berkas, setBerkas] = React.useState<File | null>(null);
  const [kunciBerkas, setKunciBerkas] = React.useState(0);
  const [nama, setNama] = React.useState("");
  const [versi, setVersi] = React.useState("");
  const [pratinjau, setPratinjau] = React.useState<{
    jumlah: number;
    checksum: string;
    contoh: { kode: string; nama: string }[];
    kolom: KolomIcd;
  } | null>(null);
  const [pemetaan, setPemetaan] = React.useState<PemetaanKolom | null>(null);
  const [err, setErr] = React.useState<Record<string, string>>({});
  const [galat, setGalat] = React.useState<string | null>(null);
  const [sibuk, mulai] = React.useTransition();

  React.useEffect(() => {
    const t = q.trim();
    if (!t) return;
    const ctl = new AbortController();
    const h = setTimeout(() => {
      fetch(`/api/icd10?q=${encodeURIComponent(t)}`, { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .then((r: { data: { id: number; kode: string; nama: string }[] }) => setHasil(r.data))
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(h);
      ctl.abort();
    };
  }, [q]);

  const kirim = (mode: "pratinjau" | "impor", peta: PemetaanKolom | null = pemetaan) =>
    mulai(async () => {
      if (!berkas) return;
      setGalat(null);
      const fd = new FormData();
      fd.set("berkas", berkas);
      fd.set("mode", mode);
      fd.set("nama", nama);
      fd.set("versi", versi);
      if (peta) {
        fd.set("kolomKode", String(peta.kode));
        fd.set("kolomNama", String(peta.nama));
      }
      const res = await fetch("/api/icd10/impor", { method: "POST", body: fd });
      const r = (await res.json()) as {
        ok?: boolean;
        error?: string;
        fieldErrors?: Record<string, string>;
        pratinjau?: typeof pratinjau;
        hasil?: { jumlah: number };
      };
      if (!r.ok) {
        setErr(r.fieldErrors ?? {});
        setGalat(r.error ?? "Berkas tidak dapat diproses");
        if (mode === "pratinjau") {
          // Pilihan kolom yang membuat berkas tidak terbaca dilepas; pemeriksaan ulang memakai tebakan awal.
          setPratinjau(null);
          setPemetaan(null);
        }
        return;
      }
      setErr({});
      if (mode === "pratinjau") {
        setPratinjau(r.pratinjau ?? null);
        if (r.pratinjau) setPemetaan({ kode: r.pratinjau.kolom.kode, nama: r.pratinjau.kolom.nama });
      } else {
        toast.success(`${formatAngka(r.hasil?.jumlah ?? 0)} kode diimpor sebagai referensi aktif`);
        setBerkas(null);
        setKunciBerkas((k) => k + 1);
        setPratinjau(null);
        setPemetaan(null);
        setNama("");
        setVersi("");
        router.refresh();
      }
    });

  return (
    <div className="flex flex-col gap-5">
      <section
        className="flex flex-col gap-3 rounded-panel border border-border bg-surface p-5"
        aria-labelledby="judul-icd-aktif"
      >
        <JudulMaster id="judul-icd-aktif" ikon={BookMarked} nada="aqua">
          Referensi aktif
        </JudulMaster>
        {aktif ? (
          <div className="flex flex-wrap items-center gap-2 text-body" data-icd-aktif>
            <span className="font-medium">{aktif.nama}</span>
            <span className="text-muted-foreground">versi {aktif.versi}</span>
            <span className="text-muted-foreground">· {formatAngka(aktif.jumlahKode)} kode · tersedia offline</span>
            {aktif.sintetis && <Badge tone="warning">Data sintetis — bukan daftar resmi</Badge>}
          </div>
        ) : (
          <Alert tone="warning" title="Daftar diagnosis belum tersedia">
            Impor daftar diagnosis agar kode dan nama bisa dicari saat pemeriksaan. Sementara itu, diagnosis bisa
            ditulis manual.
          </Alert>
        )}
        {aktif?.kolomTerbawa && (
          <Alert tone="warning" title="Nama diagnosis membawa kolom tambahan">
            Sebagian besar nama di daftar ini berakhiran “,{aktif.kolomTerbawa}” karena diimpor dengan versi aplikasi
            lama. Impor ulang berkas yang sama di bawah agar hanya kode dan nama yang tersimpan. Diagnosis yang sudah
            tercatat tidak berubah.
          </Alert>
        )}
        {aktif && (
          <div className="flex flex-col gap-2">
            <label htmlFor="cari-icd-master" className="text-caption font-medium text-muted-foreground">
              Cari kode atau nama
            </label>
            <div className="relative max-w-md">
              <Search className="absolute top-2.5 left-3 size-4 text-muted-foreground" aria-hidden />
              <Input
                id="cari-icd-master"
                type="search"
                className="pl-9"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  if (!e.target.value.trim()) setHasil(null);
                }}
              />
            </div>
            {hasil && q.trim() && (
              <ul
                className="flex max-h-72 flex-col divide-y divide-border overflow-auto rounded-field border border-border"
                data-hasil-icd
              >
                {hasil.length === 0 ? (
                  <li className="p-3 text-body text-muted-foreground">Tidak ada kode yang cocok.</li>
                ) : (
                  hasil.map((h) => (
                    <li key={h.id} className="flex gap-3 p-2.5 text-body">
                      <span className="w-20 shrink-0 font-mono">{h.kode}</span>
                      <span>{h.nama}</span>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>
        )}
      </section>

      <section
        className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-5"
        aria-labelledby="judul-impor-icd"
      >
        <JudulMaster id="judul-impor-icd" ikon={FileUp} nada="teal">
          Impor daftar diagnosis
        </JudulMaster>
        <p className="text-body text-muted-foreground">
          Gunakan berkas resmi kode diagnosis dalam format CSV (UTF-8, satu kode per baris). Sumber baru menjadi
          referensi aktif; sumber lama dinonaktifkan tanpa dihapus sehingga diagnosis lama tetap terbaca.
        </p>
        <div className="grid gap-4 md:grid-cols-3">
          <Field id="berkas-icd" label="Berkas CSV">
            {(a) => (
              <FileInput
                {...a}
                key={kunciBerkas}
                accept=".csv,.txt,text/csv,text/plain"
                berkas={berkas}
                onBerkas={(f) => {
                  setBerkas(f);
                  setPratinjau(null);
                  setPemetaan(null);
                  setGalat(null);
                }}
              />
            )}
          </Field>
          <Field
            id="nama-sumber-icd"
            label="Nama sumber"
            required
            error={err.nama}
            hint="Contoh: daftar diagnosis dari penerbit resmi"
          >
            {(a) => <Input {...a} value={nama} maxLength={120} onChange={(e) => setNama(e.target.value)} />}
          </Field>
          <Field id="versi-sumber-icd" label="Versi" required error={err.versi}>
            {(a) => <Input {...a} value={versi} maxLength={60} onChange={(e) => setVersi(e.target.value)} />}
          </Field>
        </div>
        {galat && <Alert tone="danger" title={galat} />}
        {pratinjau && (
          <div className="flex flex-col gap-2 rounded-field bg-surface-subtle p-4 text-body" data-pratinjau-icd>
            <p>
              <span className="font-medium">{formatAngka(pratinjau.jumlah)} kode</span> siap diimpor · kode berkas{" "}
              <span className="font-mono">{pratinjau.checksum.slice(0, 16)}</span>
            </p>
            {pratinjau.kolom.perluDipilih && (
              <PilihKolomIcd
                kolom={pratinjau.kolom}
                sibuk={sibuk}
                onPilih={(peta) => {
                  setPemetaan(peta);
                  kirim("pratinjau", peta);
                }}
              />
            )}
            <ul className="text-caption text-muted-foreground">
              {pratinjau.contoh.map((c) => (
                <li key={c.kode}>
                  <span className="font-mono">{c.kode}</span> {c.nama}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={!berkas}
            loading={sibuk && !pratinjau}
            onClick={() => kirim("pratinjau")}
          >
            <FileUp /> Periksa berkas
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!pratinjau}
            loading={sibuk && !!pratinjau}
            onClick={() => kirim("impor")}
          >
            Impor sebagai referensi aktif
          </Button>
        </div>
      </section>

      {sumber.length > 0 && (
        <section className="rounded-panel border border-border bg-surface" aria-labelledby="judul-sumber-icd">
          <div className="px-5 pt-5 pb-2">
            <JudulMaster id="judul-sumber-icd" ikon={History} nada="teal">
              Riwayat sumber
            </JudulMaster>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nama</TableHead>
                <TableHead>Versi</TableHead>
                <TableHead className="w-28 text-right">Jumlah kode</TableHead>
                <TableHead className="w-36">Diimpor</TableHead>
                <TableHead className="w-28">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sumber.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    {s.nama} {s.sintetis && <Badge tone="warning">Sintetis</Badge>}
                  </TableCell>
                  <TableCell>{s.versi}</TableCell>
                  <TableCell className="text-right tabular">{formatAngka(s.jumlahKode)}</TableCell>
                  <TableCell className="tabular">{formatTanggal(new Date(s.diimporAt), zona, "pendek")}</TableCell>
                  <TableCell>
                    <StatusAktif aktif={s.aktif} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}
    </div>
  );
}

type PratinjauTindakan = {
  teks: string;
  baris: BarisTindakanCsv[];
  galat: GalatTindakanCsv[];
  baru: number;
  diperbarui: number;
  sama: number;
};

function DialogImporTindakan({ daftar }: { daftar: DataMaster["tindakan"] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [berkas, setBerkas] = React.useState<File | null>(null);
  const [pratinjau, setPratinjau] = React.useState<PratinjauTindakan | null>(null);
  const [galat, setGalat] = React.useState<string | null>(null);
  const [sibuk, mulai] = React.useTransition();

  const reset = () => {
    setBerkas(null);
    setPratinjau(null);
    setGalat(null);
  };

  const baca = async (f: File | null) => {
    reset();
    setBerkas(f);
    if (!f) return;
    if (f.size > MAKS_BERKAS_TINDAKAN) return setGalat("Berkas melebihi 512 KB.");
    const teks = await f.text();
    try {
      const { baris, galat: g } = bacaTindakanCsv(teks);
      const peta = new Map(daftar.map((t) => [kunciNamaTindakan(t.nama), t]));
      let baru = 0;
      let diperbarui = 0;
      for (const b of baris) {
        const lama = peta.get(kunciNamaTindakan(b.nama));
        if (!lama) baru++;
        else if (
          (b.kode !== null && b.kode !== lama.kodeIcd9cm) ||
          (b.tarif !== null && (lama.tarif === null || b.tarif !== BigInt(lama.tarif)))
        )
          diperbarui++;
      }
      setPratinjau({ teks, baris, galat: g, baru, diperbarui, sama: baris.length - baru - diperbarui });
    } catch (err) {
      setGalat(err instanceof Error ? err.message : "Berkas tidak dapat dibaca");
    }
  };

  const impor = () =>
    pratinjau &&
    mulai(async () => {
      const r = await aksiImporMasterTindakan(pratinjau.teks);
      if (!r.ok || !r.hasil) return setGalat(r.error ?? "Impor gagal");
      const h = r.hasil;
      toast.success(`${formatAngka(h.baru)} tindakan baru, ${formatAngka(h.diperbarui)} diperbarui`);
      setOpen(false);
      reset();
      router.refresh();
    });

  const bisaImpor = !!pratinjau && pratinjau.baru + pratinjau.diperbarui > 0;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <FileUp /> Impor CSV
      </Button>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Impor tindakan dari CSV</DialogTitle>
          <DialogDescription>
            Kolom yang dibaca: kode, nama, dan tarif. Kode dan tarif boleh kosong. Baris judul dikenali otomatis; tanpa
            judul, urutannya kode, nama, tarif.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <pre className="rounded-field bg-surface-subtle px-4 py-3 font-mono text-caption text-muted-foreground">
            {["kode;nama;tarif", "23.2;Tumpatan komposit;250000", ";Konsultasi;50000"].join("\n")}
          </pre>
          <Field id="berkas-tindakan" label="Berkas CSV">
            {(a) => (
              <FileInput {...a} accept=".csv,.txt,text/csv,text/plain" berkas={berkas} onBerkas={(f) => void baca(f)} />
            )}
          </Field>
          {galat && <Alert tone="danger" title={galat} />}
          {pratinjau && (
            <div className="flex flex-col gap-2 rounded-field bg-surface-subtle p-4 text-body" data-pratinjau-tindakan>
              <p>
                <span className="font-medium">{formatAngka(pratinjau.baru)} baru</span> ·{" "}
                {formatAngka(pratinjau.diperbarui)} diperbarui · {formatAngka(pratinjau.sama)} tidak berubah
                {pratinjau.galat.length > 0 && <> · {formatAngka(pratinjau.galat.length)} dilewati</>}
              </p>
              {pratinjau.baru > 0 && (
                <p className="text-caption text-muted-foreground">
                  Tindakan baru ditandai perlu consent. Ubah di daftar bila tidak perlu.
                </p>
              )}
              {pratinjau.galat.length > 0 && (
                <ul className="flex flex-col gap-0.5 text-caption text-danger">
                  {pratinjau.galat.slice(0, 5).map((g) => (
                    <li key={g.nomor}>
                      Baris {g.nomor}: {g.pesan}
                    </li>
                  ))}
                  {pratinjau.galat.length > 5 && <li>dan {formatAngka(pratinjau.galat.length - 5)} baris lain</li>}
                </ul>
              )}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Batal
            </Button>
          </DialogClose>
          <Button type="button" variant="primary" loading={sibuk} disabled={!bisaImpor} onClick={impor}>
            Impor
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type FormTindakan = {
  nama: string;
  kodeIcd9cm: string;
  memerlukanConsent: "" | "ya" | "tidak";
  tarif: string;
  aktif: boolean;
};

function TabTindakanMaster({ daftar }: { daftar: DataMaster["tindakan"] }) {
  const [edit, setEdit] = React.useState<{ id: number | null; form: FormTindakan } | null>(null);
  const { sibuk, err, setErr, jalankan } = useSimpan();
  const buka = (t?: DataMaster["tindakan"][number]) => {
    setErr({});
    setEdit({
      id: t?.id ?? null,
      form: t
        ? {
            nama: t.nama,
            kodeIcd9cm: t.kodeIcd9cm ?? "",
            memerlukanConsent: t.memerlukanConsent ? "ya" : "tidak",
            tarif: t.tarif === null ? "" : formatAngka(t.tarif),
            aktif: t.aktif,
          }
        : { nama: "", kodeIcd9cm: "", memerlukanConsent: "", tarif: "", aktif: true },
    });
  };
  const f = edit?.form;
  const ubah = (p: Partial<FormTindakan>) => setEdit((e) => (e ? { ...e, form: { ...e.form, ...p } } : e));

  return (
    <section className="rounded-panel border border-border bg-surface" aria-labelledby="judul-master-tindakan">
      <div className="flex flex-wrap items-center gap-2 px-5 pt-5 pb-2">
        <JudulMaster id="judul-master-tindakan" ikon={Stethoscope} nada="mint">
          Tindakan
        </JudulMaster>
        <span className="ml-auto flex gap-2">
          <DialogImporTindakan daftar={daftar} />
          <Button type="button" variant="primary" size="sm" onClick={() => buka()}>
            <Plus /> Tambah tindakan
          </Button>
        </span>
      </div>
      <p className="px-5 pb-3 text-caption text-muted-foreground">
        Nama, kebutuhan consent, dan tarif disalin saat dipakai, sehingga perubahan di sini tidak mengubah catatan atau
        tagihan lama. Tarif menjadi nilai awal tagihan dan tetap bisa disesuaikan per kunjungan.
      </p>
      {daftar.length === 0 ? (
        <EmptyState
          icon={Stethoscope}
          title="Belum ada tindakan"
          description="Tambahkan tindakan yang sering dilakukan di praktik."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama tindakan</TableHead>
              <TableHead className="w-32">Kode tindakan</TableHead>
              <TableHead className="w-36">Consent</TableHead>
              <TableHead className="w-36 text-right">Tarif</TableHead>
              <TableHead className="w-28 text-right">Dipakai</TableHead>
              <TableHead className="w-28">Status</TableHead>
              <TableHead className="w-16">
                <span className="sr-only">Aksi</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {daftar.map((t) => (
              <TableRow key={t.id} data-master-tindakan={t.nama}>
                <TableCell>
                  {t.nama} {t.sintetis && <Badge tone="warning">Sintetis</Badge>}
                </TableCell>
                <TableCell className="font-mono">{t.kodeIcd9cm ?? "—"}</TableCell>
                <TableCell>{t.memerlukanConsent ? "Perlu consent" : "Tidak perlu"}</TableCell>
                <TableCell className="text-right tabular">
                  {t.tarif === null ? (
                    <span className="text-muted-foreground">Belum diisi</span>
                  ) : (
                    formatRupiah(t.tarif)
                  )}
                </TableCell>
                <TableCell className="text-right tabular">{formatAngka(t.dipakai)}</TableCell>
                <TableCell>
                  <StatusAktif aktif={t.aktif} />
                </TableCell>
                <TableCell>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Ubah ${t.nama}`}
                    onClick={() => buka(t)}
                  >
                    <Pencil />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {f && (
        <DialogForm
          open={!!edit}
          onOpenChange={(o) => !o && setEdit(null)}
          judul={edit?.id ? "Ubah tindakan" : "Tambah tindakan"}
          sibuk={sibuk}
          onSimpan={() =>
            jalankan(
              () =>
                aksiSimpanMasterTindakan(edit!.id, {
                  nama: f.nama,
                  kodeIcd9cm: f.kodeIcd9cm,
                  memerlukanConsent: f.memerlukanConsent === "" ? null : f.memerlukanConsent === "ya",
                  tarif: f.tarif,
                  aktif: f.aktif,
                }),
              "Master tindakan disimpan",
              () => setEdit(null),
            )
          }
        >
          <Field id="nama-master-tindakan" label="Nama tindakan" required error={err.nama}>
            {(a) => <Input {...a} value={f.nama} maxLength={200} onChange={(e) => ubah({ nama: e.target.value })} />}
          </Field>
          <Field id="kode-master-tindakan" label="Kode tindakan" optional error={err.kodeIcd9cm}>
            {(a) => (
              <Input
                {...a}
                value={f.kodeIcd9cm}
                maxLength={20}
                onChange={(e) => ubah({ kodeIcd9cm: e.target.value })}
              />
            )}
          </Field>
          <Field
            id="tarif-master-tindakan"
            label="Tarif (Rp)"
            optional
            error={err.tarif}
            hint="Kosongkan bila tarif ditentukan saat pembayaran"
          >
            {(a) => (
              <Input
                {...a}
                inputMode="numeric"
                value={f.tarif}
                maxLength={20}
                onChange={(e) => ubah({ tarif: e.target.value })}
                onBlur={() => {
                  const n = parseRupiah(f.tarif);
                  if (n !== null) ubah({ tarif: formatAngka(n) });
                }}
              />
            )}
          </Field>
          <div className="flex flex-col gap-1.5">
            <RadioCards
              label="Kebutuhan consent"
              value={f.memerlukanConsent}
              onValueChange={(v) => ubah({ memerlukanConsent: v as "ya" | "tidak" })}
              options={[
                { value: "ya", label: "Perlu consent" },
                { value: "tidak", label: "Tidak perlu consent" },
              ]}
            />
            {err.memerlukanConsent && <p className="text-caption text-danger">{err.memerlukanConsent}</p>}
          </div>
          <KotakAktif id="aktif-master-tindakan" aktif={f.aktif} onChange={(v) => ubah({ aktif: v })} />
        </DialogForm>
      )}
    </section>
  );
}

type FormKondisi = {
  kode: string;
  nama: string;
  cakupan: "" | "GIGI" | "PERMUKAAN";
  simbol: string;
  warna: string;
  singkatan: string;
};

function TabKondisi({ daftar }: { daftar: DataMaster["kondisi"] }) {
  const [baru, setBaru] = React.useState<FormKondisi | null>(null);
  const [edit, setEdit] = React.useState<{ id: number; nama: string; aktif: boolean; kode: string } | null>(null);
  const { sibuk, err, setErr, jalankan } = useSimpan();
  const simbolBoleh: readonly string[] =
    baru?.cakupan === "PERMUKAAN" ? SIMBOL_PERMUKAAN : baru?.cakupan === "GIGI" ? SIMBOL_GIGI : [];
  const ubah = (p: Partial<FormKondisi>) => setBaru((b) => (b ? { ...b, ...p } : b));

  return (
    <section className="rounded-panel border border-border bg-surface" aria-labelledby="judul-master-kondisi">
      <div className="flex flex-wrap items-center gap-2 px-5 pt-5 pb-2">
        <JudulMaster id="judul-master-kondisi" ikon={Palette} nada="teal">
          Kamus kondisi gigi
        </JudulMaster>
        <Button
          type="button"
          variant="primary"
          size="sm"
          className="ml-auto"
          onClick={() => {
            setErr({});
            setBaru({ kode: "", nama: "", cakupan: "", simbol: "", warna: "", singkatan: "" });
          }}
        >
          <Plus /> Tambah kondisi
        </Button>
      </div>
      <p className="px-5 pb-3 text-caption text-muted-foreground">
        Kamus mengikuti standar praktik yang disetujui dokter. Kode, cakupan, simbol, dan warna tidak dapat diubah
        setelah dibuat agar odontogram lama tetap tampil sama; buat kondisi baru lalu nonaktifkan yang lama bila perlu.
      </p>
      {daftar.length === 0 ? (
        <EmptyState
          icon={Palette}
          title="Kamus kondisi gigi masih kosong"
          description="Tambahkan kondisi agar temuan odontogram bisa dicatat."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-14">Simbol</TableHead>
              <TableHead className="w-28">Kode</TableHead>
              <TableHead>Nama</TableHead>
              <TableHead className="w-32">Cakupan</TableHead>
              <TableHead className="w-24">Singkatan</TableHead>
              <TableHead className="w-24 text-right">Dipakai</TableHead>
              <TableHead className="w-28">Status</TableHead>
              <TableHead className="w-16">
                <span className="sr-only">Aksi</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {daftar.map((k) => (
              <TableRow key={k.id} data-master-kondisi={k.kode}>
                <TableCell>
                  <ContohSimbol simbol={k.simbol} warna={k.warna} cakupan={k.cakupan} />
                </TableCell>
                <TableCell className="font-mono">{k.kode}</TableCell>
                <TableCell>
                  {k.nama} {k.sintetis && <Badge tone="warning">Sintetis</Badge>}
                </TableCell>
                <TableCell>{k.cakupan === "GIGI" ? "Seluruh gigi" : "Permukaan"}</TableCell>
                <TableCell className="font-semibold">{k.singkatan}</TableCell>
                <TableCell className="text-right tabular">{formatAngka(k.dipakai)}</TableCell>
                <TableCell>
                  <StatusAktif aktif={k.aktif} />
                </TableCell>
                <TableCell>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Ubah ${k.nama}`}
                    onClick={() => {
                      setErr({});
                      setEdit({ id: k.id, nama: k.nama, aktif: k.aktif, kode: k.kode });
                    }}
                  >
                    <Pencil />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {baru && (
        <DialogForm
          open={!!baru}
          onOpenChange={(o) => !o && setBaru(null)}
          judul="Tambah kondisi gigi"
          sibuk={sibuk}
          onSimpan={() =>
            jalankan(
              () =>
                aksiBuatKondisi({
                  ...baru,
                  cakupan: baru.cakupan as "GIGI" | "PERMUKAAN",
                  warna: baru.warna as (typeof WARNA_KONDISI)[number],
                }),
              "Kondisi gigi ditambahkan",
              () => setBaru(null),
            )
          }
        >
          <div className="grid gap-4 md:grid-cols-[10rem_1fr]">
            <Field id="kode-kondisi" label="Kode" required error={err.kode}>
              {(a) => (
                <Input {...a} value={baru.kode} maxLength={20} onChange={(e) => ubah({ kode: e.target.value })} />
              )}
            </Field>
            <Field id="nama-kondisi" label="Nama kondisi" required error={err.nama}>
              {(a) => (
                <Input {...a} value={baru.nama} maxLength={200} onChange={(e) => ubah({ nama: e.target.value })} />
              )}
            </Field>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field id="cakupan-kondisi" label="Cakupan" required error={err.cakupan}>
              {(a) => (
                <Select
                  {...a}
                  value={baru.cakupan || undefined}
                  placeholder="Pilih cakupan"
                  onValueChange={(v) => ubah({ cakupan: v as "GIGI" | "PERMUKAAN", simbol: "" })}
                  options={[
                    { value: "PERMUKAAN", label: "Permukaan gigi" },
                    { value: "GIGI", label: "Seluruh gigi" },
                  ]}
                />
              )}
            </Field>
            <Field id="simbol-kondisi" label="Simbol" required error={err.simbol}>
              {(a) => (
                <Select
                  {...a}
                  value={baru.simbol || undefined}
                  placeholder={baru.cakupan ? "Pilih simbol" : "Pilih cakupan dahulu"}
                  disabled={!baru.cakupan}
                  onValueChange={(v) => ubah({ simbol: v })}
                  options={simbolBoleh.map((s) => ({ value: s, label: LABEL_SIMBOL[s] }))}
                />
              )}
            </Field>
            <Field id="warna-kondisi" label="Warna" required error={err.warna}>
              {(a) => (
                <Select
                  {...a}
                  value={baru.warna || undefined}
                  placeholder="Pilih warna"
                  onValueChange={(v) => ubah({ warna: v })}
                  options={WARNA_KONDISI.map((w) => ({ value: w, label: LABEL_WARNA[w] }))}
                />
              )}
            </Field>
            <Field
              id="singkatan-kondisi"
              label="Singkatan"
              required
              error={err.singkatan}
              hint="1–4 karakter, tampil di diagram"
            >
              {(a) => (
                <Input
                  {...a}
                  value={baru.singkatan}
                  maxLength={4}
                  onChange={(e) => ubah({ singkatan: e.target.value })}
                />
              )}
            </Field>
          </div>
          {baru.cakupan && baru.simbol && baru.warna && (
            <p className="flex items-center gap-2 text-body">
              <ContohSimbol simbol={baru.simbol} warna={baru.warna} cakupan={baru.cakupan} /> Pratinjau simbol
            </p>
          )}
        </DialogForm>
      )}
      {edit && (
        <DialogForm
          open={!!edit}
          onOpenChange={(o) => !o && setEdit(null)}
          judul={`Ubah kondisi ${edit.kode}`}
          deskripsi="Simbol, warna, dan cakupan tetap. Temuan lama menyimpan nama kondisi saat dicatat."
          sibuk={sibuk}
          onSimpan={() =>
            jalankan(
              () => aksiUbahKondisi(edit.id, { nama: edit.nama, aktif: edit.aktif }),
              "Kondisi gigi disimpan",
              () => setEdit(null),
            )
          }
        >
          <Field id="ubah-nama-kondisi" label="Nama kondisi" required error={err.nama}>
            {(a) => (
              <Input
                {...a}
                value={edit.nama}
                maxLength={200}
                onChange={(e) => setEdit({ ...edit, nama: e.target.value })}
              />
            )}
          </Field>
          <KotakAktif id="aktif-kondisi" aktif={edit.aktif} onChange={(v) => setEdit({ ...edit, aktif: v })} />
        </DialogForm>
      )}
    </section>
  );
}

function TabJenisPasien({ daftar }: { daftar: DataMaster["jenisPasien"] }) {
  const [edit, setEdit] = React.useState<{ id: number | null; nama: string; aktif: boolean } | null>(null);
  const { sibuk, err, setErr, jalankan } = useSimpan();
  return (
    <section className="rounded-panel border border-border bg-surface" aria-labelledby="judul-jenis-pasien">
      <div className="flex flex-wrap items-center gap-2 px-5 pt-5 pb-2">
        <JudulMaster id="judul-jenis-pasien" ikon={Users} nada="teal">
          Jenis pasien
        </JudulMaster>
        <Button
          type="button"
          variant="primary"
          size="sm"
          className="ml-auto"
          onClick={() => {
            setErr({});
            setEdit({ id: null, nama: "", aktif: true });
          }}
        >
          <Plus /> Tambah jenis pasien
        </Button>
      </div>
      <p className="px-5 pb-3 text-caption text-muted-foreground">
        Pilihan jenis pasien selain Umum menunggu konfirmasi klien. Jenis yang dinonaktifkan tetap tampil pada pasien
        lama.
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nama</TableHead>
            <TableHead className="w-32 text-right">Jumlah pasien</TableHead>
            <TableHead className="w-28">Status</TableHead>
            <TableHead className="w-16">
              <span className="sr-only">Aksi</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {daftar.map((j) => (
            <TableRow key={j.id} data-jenis-pasien={j.nama}>
              <TableCell>{j.nama}</TableCell>
              <TableCell className="text-right tabular">{formatAngka(j.dipakai)}</TableCell>
              <TableCell>
                <StatusAktif aktif={j.aktif} />
              </TableCell>
              <TableCell>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Ubah ${j.nama}`}
                  onClick={() => {
                    setErr({});
                    setEdit({ id: j.id, nama: j.nama, aktif: j.aktif });
                  }}
                >
                  <Pencil />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {edit && (
        <DialogForm
          open={!!edit}
          onOpenChange={(o) => !o && setEdit(null)}
          judul={edit.id ? "Ubah jenis pasien" : "Tambah jenis pasien"}
          sibuk={sibuk}
          onSimpan={() =>
            jalankan(
              () => aksiSimpanJenisPasien(edit.id, { nama: edit.nama, aktif: edit.aktif }),
              "Jenis pasien disimpan",
              () => setEdit(null),
            )
          }
        >
          <Field id="nama-jenis-pasien" label="Nama jenis pasien" required error={err.nama}>
            {(a) => (
              <Input
                {...a}
                value={edit.nama}
                maxLength={100}
                onChange={(e) => setEdit({ ...edit, nama: e.target.value })}
              />
            )}
          </Field>
          <KotakAktif id="aktif-jenis-pasien" aktif={edit.aktif} onChange={(v) => setEdit({ ...edit, aktif: v })} />
          {err.aktif && <p className="text-caption text-danger">{err.aktif}</p>}
        </DialogForm>
      )}
    </section>
  );
}

function PilihKolomIcd({
  kolom,
  sibuk,
  onPilih,
}: {
  kolom: KolomIcd;
  sibuk: boolean;
  onPilih: (peta: PemetaanKolom) => void;
}) {
  const opsi = Array.from({ length: kolom.jumlah }, (_, i) => {
    const contoh = kolom.contoh[0]?.[i] ?? "";
    const nama = kolom.judul?.[i] || `Kolom ${i + 1}`;
    return {
      value: String(i),
      label: contoh ? `${nama} — ${contoh.length > 40 ? `${contoh.slice(0, 40)}…` : contoh}` : nama,
    };
  });
  return (
    <div className="flex flex-col gap-3 border-y border-border py-3" data-pilih-kolom-icd>
      <p className="text-caption text-muted-foreground">
        Berkas berisi {kolom.jumlah} kolom. Pastikan kolom kode dan nama sudah benar; kolom lain tidak diimpor.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="kolom-kode-icd" label="Kolom kode">
          {(a) => (
            <Select
              {...a}
              value={String(kolom.kode)}
              disabled={sibuk}
              onValueChange={(v) => onPilih({ kode: Number(v), nama: kolom.nama })}
              options={opsi.filter((o) => o.value !== String(kolom.nama))}
            />
          )}
        </Field>
        <Field id="kolom-nama-icd" label="Kolom nama">
          {(a) => (
            <Select
              {...a}
              value={String(kolom.nama)}
              disabled={sibuk}
              onValueChange={(v) => onPilih({ kode: kolom.kode, nama: Number(v) })}
              options={opsi.filter((o) => o.value !== String(kolom.kode))}
            />
          )}
        </Field>
      </div>
    </div>
  );
}
