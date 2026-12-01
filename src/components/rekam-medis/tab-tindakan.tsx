"use client";

import { Pencil, Plus, Printer, Save, Stethoscope, Trash2, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { aksiCatatDokumen } from "@/app/(app)/cetak/actions";
import { aksiHapusPembayaran, aksiSimpanPembayaran } from "@/app/(app)/rekam-medis/pengesahan-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DateInput } from "@/components/ui/date-input";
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
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { jalurDokumen, jalurPratinjau } from "@/lib/dokumen";
import { formatAngka, formatRupiah, parseRupiah } from "@/lib/format";
import { isFdiValid } from "@/lib/odontogram";
import { formatJam, formatTanggal, tanggalKey, type ZonaPraktik } from "@/lib/time";
import type { MasterTindakanItem } from "@/server/master/tindakan";
import type { DataPembayaran, RevisiPembayaran } from "@/server/pembayaran/service";
import type { IsiWorkspace } from "./tipe";

let urutKunci = 0;
const kunciBaru = () => `baru-${Date.now()}-${urutKunci++}`;

type ModeDialog = { mode: "master" | "manual"; kunci: string | null };
type FormTindakan = {
  masterTindakanId: number | null;
  nama: string;
  jumlah: string;
  gigiFdi: string;
  memerlukanConsent: boolean | null;
};

function labelConsent(v: boolean | null) {
  return v === null ? "Belum ditentukan" : v ? "Perlu consent" : "Tidak perlu";
}

function validasiTindakan(f: FormTindakan, mode: ModeDialog["mode"]) {
  const e: Record<string, string> = {};
  if (mode === "master" && !f.masterTindakanId) e.master = "Pilih tindakan dari master";
  if (mode === "manual" && !f.nama.trim()) e.nama = "Nama tindakan wajib diisi";
  if (!/^\d{1,3}$/.test(f.jumlah) || Number(f.jumlah) < 1) e.jumlah = "Jumlah minimal 1";
  if (f.gigiFdi && !(/^\d{2}$/.test(f.gigiFdi) && isFdiValid(Number(f.gigiFdi))))
    e.gigiFdi = "Nomor gigi FDI tidak valid";
  return e;
}

function DialogTindakan({
  buka,
  onTutup,
  master,
  awal,
  onSimpan,
}: {
  buka: ModeDialog | null;
  onTutup: () => void;
  master: MasterTindakanItem[];
  awal: FormTindakan | null;
  onSimpan: (f: FormTindakan) => void;
}) {
  return (
    <Dialog open={!!buka} onOpenChange={(o) => !o && onTutup()}>
      <DialogContent size="md">
        {buka && <IsiDialogTindakan buka={buka} master={master} awal={awal} onSimpan={onSimpan} />}
      </DialogContent>
    </Dialog>
  );
}

function IsiDialogTindakan({
  buka,
  master,
  awal,
  onSimpan,
}: {
  buka: ModeDialog;
  master: MasterTindakanItem[];
  awal: FormTindakan | null;
  onSimpan: (f: FormTindakan) => void;
}) {
  const [f, setF] = React.useState<FormTindakan>(
    awal ?? { masterTindakanId: null, nama: "", jumlah: "1", gigiFdi: "", memerlukanConsent: null },
  );
  const [err, setErr] = React.useState<Record<string, string>>({});
  const edit = buka.kunci !== null;
  const set = (patch: Partial<FormTindakan>) => setF((v) => ({ ...v, ...patch }));

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const hasil = validasiTindakan(f, buka.mode);
        setErr(hasil);
        if (Object.keys(hasil).length === 0) onSimpan({ ...f, nama: f.nama.trim() });
      }}
      className="flex min-h-0 flex-col"
    >
      <DialogHeader className="flex-row items-center gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-primary-fill text-primary-on">
          <Stethoscope aria-hidden className="size-6" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <DialogTitle className="text-section">{edit ? "Ubah tindakan" : "Tambah tindakan"}</DialogTitle>
          <DialogDescription>
            {buka.mode === "master" ? "Pilih tindakan dari Data Master." : "Catat tindakan yang tidak ada di master."}
          </DialogDescription>
        </div>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-4">
        {buka.mode === "master" ? (
          edit ? (
            <div className="flex flex-wrap items-center gap-2 rounded-field bg-surface-subtle px-4 py-3">
              <span className="font-medium">{f.nama}</span>
              <Badge tone="neutral">Master</Badge>
            </div>
          ) : (
            <Field id="pilih-master-tindakan" label="Tindakan dari master" required error={err.master}>
              {(a) => (
                <Combobox
                  {...a}
                  value={f.masterTindakanId ? String(f.masterTindakanId) : null}
                  items={master.map((m) => ({
                    value: String(m.id),
                    label: m.nama,
                    detail:
                      [m.kodeIcd9cm, m.memerlukanConsent ? "perlu consent" : null].filter(Boolean).join(" · ") ||
                      undefined,
                  }))}
                  placeholder="Pilih tindakan"
                  searchPlaceholder="Cari tindakan…"
                  onValueChange={(v) => {
                    const m = master.find((x) => String(x.id) === v);
                    if (m) set({ masterTindakanId: m.id, nama: m.nama, memerlukanConsent: m.memerlukanConsent });
                  }}
                />
              )}
            </Field>
          )
        ) : (
          <Field id="nama-tindakan" label="Nama tindakan" required error={err.nama}>
            {(a) => <Input {...a} value={f.nama} maxLength={200} onChange={(e) => set({ nama: e.target.value })} />}
          </Field>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field id="jumlah-tindakan" label="Jumlah" required error={err.jumlah}>
            {(a) => (
              <Input
                {...a}
                inputMode="numeric"
                value={f.jumlah}
                maxLength={3}
                onChange={(e) => set({ jumlah: e.target.value })}
              />
            )}
          </Field>
          <Field id="gigi-tindakan" label="Gigi (FDI)" optional error={err.gigiFdi}>
            {(a) => (
              <Input
                {...a}
                inputMode="numeric"
                placeholder="—"
                value={f.gigiFdi}
                maxLength={2}
                onChange={(e) => set({ gigiFdi: e.target.value })}
              />
            )}
          </Field>
        </div>
        {buka.mode === "manual" ? (
          <Field id="consent-tindakan" label="Kebutuhan consent">
            {(a) => (
              <Select
                {...a}
                value={f.memerlukanConsent === null ? undefined : f.memerlukanConsent ? "ya" : "tidak"}
                placeholder="Tentukan"
                onValueChange={(v) => set({ memerlukanConsent: v === "ya" })}
                options={[
                  { value: "ya", label: "Perlu consent" },
                  { value: "tidak", label: "Tidak perlu" },
                ]}
              />
            )}
          </Field>
        ) : (
          f.masterTindakanId && (
            <p className="text-caption text-muted-foreground">
              Kebutuhan consent mengikuti master: {labelConsent(f.memerlukanConsent).toLowerCase()}.
            </p>
          )
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Batal
          </Button>
        </DialogClose>
        <Button type="submit" variant="primary">
          <Save /> Simpan
        </Button>
      </DialogFooter>
    </form>
  );
}

export function TabTindakan({
  isi,
  ubah,
  master,
  readOnly,
  error,
}: {
  isi: IsiWorkspace;
  ubah: (patch: Partial<IsiWorkspace>) => void;
  master: MasterTindakanItem[];
  readOnly: boolean;
  error?: Record<string, string>;
}) {
  const [buka, setBuka] = React.useState<ModeDialog | null>(null);
  const daftar = isi.tindakan;
  const awal = buka?.kunci ? (daftar.find((t) => t.kunci === buka.kunci) ?? null) : null;

  const simpan = (f: FormTindakan) => {
    if (buka?.kunci) {
      ubah({ tindakan: daftar.map((t) => (t.kunci === buka.kunci ? { ...t, ...f } : t)) });
    } else {
      ubah({ tindakan: [...daftar, { ...f, kunci: kunciBaru() }] });
    }
    setBuka(null);
  };

  return (
    <section
      aria-labelledby="judul-tindakan"
      className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="judul-tindakan" className="text-panel font-semibold">
          Tindakan medis
        </h3>
        {!readOnly && (
          <div className="ml-auto flex flex-wrap gap-2">
            {master.length > 0 && (
              <Button type="button" variant="primary" onClick={() => setBuka({ mode: "master", kunci: null })}>
                <Plus /> Tambah dari master
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => setBuka({ mode: "manual", kunci: null })}>
              <Plus /> Tambah tindakan manual
            </Button>
          </div>
        )}
      </div>
      {error?.tindakan && (
        <p role="alert" className="text-body text-danger">
          {error.tindakan}
        </p>
      )}
      {daftar.length === 0 ? (
        <p className="text-body text-muted-foreground">Belum ada tindakan yang dicatat pada kunjungan ini.</p>
      ) : (
        <div className="overflow-hidden rounded-[16px] border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nama tindakan</TableHead>
                <TableHead className="w-24">Jumlah</TableHead>
                <TableHead className="w-28">Gigi (FDI)</TableHead>
                <TableHead className="w-44">Consent</TableHead>
                {!readOnly && <TableHead className="w-28 text-right">Aksi</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {daftar.map((t, i) => {
                const pesan = ["nama", "jumlah", "gigiFdi"]
                  .map((k) => error?.[`tindakan.${i}.${k}`])
                  .filter(Boolean)
                  .join(" · ");
                const label = t.nama || `Tindakan ${i + 1}`;
                return (
                  <TableRow key={t.kunci} data-tindakan={i}>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{label}</span>
                        {t.masterTindakanId && <Badge tone="neutral">Master</Badge>}
                      </div>
                      {pesan && <p className="mt-1 text-caption text-danger">{pesan}</p>}
                    </TableCell>
                    <TableCell className="tabular">{t.jumlah}</TableCell>
                    <TableCell className="tabular">{t.gigiFdi || "—"}</TableCell>
                    <TableCell>{labelConsent(t.memerlukanConsent)}</TableCell>
                    {!readOnly && (
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Ubah ${label}`}
                          onClick={() => setBuka({ mode: t.masterTindakanId ? "master" : "manual", kunci: t.kunci })}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Hapus ${label}`}
                          onClick={() => ubah({ tindakan: daftar.filter((x) => x.kunci !== t.kunci) })}
                        >
                          <Trash2 />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <DialogTindakan
        key={buka ? `${buka.mode}-${buka.kunci ?? "baru"}` : "tutup"}
        buka={buka}
        onTutup={() => setBuka(null)}
        master={master}
        awal={awal}
        onSimpan={simpan}
      />
    </section>
  );
}

type FormBayar = { nominal: string; tanggalBayar: string | null; catatan: string };

export function PanelPembayaran({
  pemeriksaanId,
  awal,
  riwayatAwal,
  statusPemeriksaan,
  zona,
  onKotor,
}: {
  pemeriksaanId: string;
  awal: DataPembayaran | null;
  riwayatAwal: RevisiPembayaran[];
  statusPemeriksaan: string;
  zona: ZonaPraktik;
  onKotor: (kotor: boolean) => void;
}) {
  const [data, setData] = React.useState(awal);
  const router = useRouter();
  const riwayat = riwayatAwal;
  const [edit, setEdit] = React.useState(false);
  const [form, setForm] = React.useState<FormBayar>({ nominal: "", tanggalBayar: null, catatan: "" });
  const [alasan, setAlasan] = React.useState("");
  const [err, setErr] = React.useState<Record<string, string>>({});
  const [hapus, setHapus] = React.useState(false);
  const [sibuk, mulai] = React.useTransition();
  const final = statusPemeriksaan === "FINAL";
  const batal = statusPemeriksaan === "BATAL";

  React.useEffect(() => {
    onKotor(edit);
    return () => onKotor(false);
  }, [edit, onKotor]);

  const buka = () => {
    setForm(
      data
        ? { nominal: formatAngka(data.nominal), tanggalBayar: data.tanggalBayar, catatan: data.catatan ?? "" }
        : { nominal: "", tanggalBayar: tanggalKey(new Date(), zona), catatan: "" },
    );
    setAlasan("");
    setErr({});
    setEdit(true);
  };

  const simpan = () =>
    mulai(async () => {
      const r = await aksiSimpanPembayaran(
        pemeriksaanId,
        data?.revisi ?? 0,
        { nominal: form.nominal, tanggalBayar: form.tanggalBayar ?? "", catatan: form.catatan },
        final && data ? alasan : null,
      );
      if (r.ok && r.pembayaran) {
        setData(r.pembayaran);
        setEdit(false);
        toast.success("Pembayaran disimpan");
        void cetakOtomatis(pemeriksaanId);
        if (final && data) router.refresh();
      } else {
        setErr(r.fieldErrors ?? {});
        toast.error(r.error ?? "Pembayaran gagal disimpan");
      }
    });

  return (
    <section
      aria-labelledby="judul-pembayaran"
      className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-5"
      data-pembayaran
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="judul-pembayaran" className="text-panel font-semibold">
          Pembayaran kunjungan
        </h3>
        {!batal && (
          <div className="ml-auto flex gap-2">
            <Button type="button" variant={data ? "outline" : "primary"} size="sm" onClick={buka}>
              {data ? <Pencil /> : <Wallet />} {data ? "Ubah pembayaran" : "Catat pembayaran"}
            </Button>
            {data && (
              <Button asChild variant="outline" size="sm">
                <Link href={jalurPratinjau("pembayaran", pemeriksaanId)}>
                  <Printer /> Cetak bukti
                </Link>
              </Button>
            )}
            {data && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setHapus(true)}>
                <Trash2 /> Hapus
              </Button>
            )}
          </div>
        )}
      </div>
      <p className="text-caption text-muted-foreground">
        Satu nominal per kunjungan, terpisah dari status rekam medis. Aplikasi tidak menghitung tagihan atau status
        lunas.
      </p>

      {data ? (
        <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1.5 text-body">
          <dt className="text-muted-foreground">Nominal</dt>
          <dd className="font-semibold tabular" data-nominal>
            {formatRupiah(data.nominal)}
          </dd>
          <dt className="text-muted-foreground">Tanggal bayar</dt>
          <dd>{formatTanggal(new Date(`${data.tanggalBayar}T12:00:00Z`), zona, "panjang")}</dd>
          {data.catatan && (
            <>
              <dt className="text-muted-foreground">Catatan</dt>
              <dd className="whitespace-pre-wrap">{data.catatan}</dd>
            </>
          )}
        </dl>
      ) : (
        <p className="text-body" data-nominal>
          Belum diisi
        </p>
      )}

      <Dialog open={edit} onOpenChange={setEdit}>
        <DialogContent size="md">
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              simpan();
            }}
            className="flex min-h-0 flex-col"
          >
            <DialogHeader className="flex-row items-center gap-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-primary-fill text-primary-on">
                <Wallet aria-hidden className="size-6" />
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <DialogTitle className="text-section">{data ? "Ubah pembayaran" : "Catat pembayaran"}</DialogTitle>
                <DialogDescription>Satu nominal per kunjungan, berdasarkan tanggal bayar.</DialogDescription>
              </div>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-4">
              {final && data && (
                <Alert tone="info" title="Pemeriksaan sudah final">
                  Perubahan pembayaran dicatat dengan alasan dan tidak mengubah isi rekam medis.
                </Alert>
              )}
              <div className="grid gap-4 md:grid-cols-2">
                <Field
                  id="nominal-bayar"
                  label="Nominal pembayaran (Rp)"
                  error={err.nominal}
                  hint="Isi 0 jika tidak ada biaya."
                >
                  {(a) => (
                    <Input
                      {...a}
                      inputMode="numeric"
                      value={form.nominal}
                      maxLength={20}
                      onChange={(e) => setForm({ ...form, nominal: e.target.value })}
                      onBlur={() => {
                        const n = parseRupiah(form.nominal);
                        if (n !== null) setForm((f) => ({ ...f, nominal: formatAngka(n) }));
                      }}
                    />
                  )}
                </Field>
                <Field id="tanggal-bayar" label="Tanggal bayar" error={err.tanggalBayar}>
                  {(a) => (
                    <DateInput
                      {...a}
                      value={form.tanggalBayar}
                      onValueChange={(v) => setForm({ ...form, tanggalBayar: v })}
                    />
                  )}
                </Field>
                <Field
                  id="catatan-bayar"
                  label="Catatan pembayaran"
                  optional
                  error={err.catatan}
                  className="md:col-span-2"
                >
                  {(a) => (
                    <Input
                      {...a}
                      value={form.catatan}
                      maxLength={500}
                      onChange={(e) => setForm({ ...form, catatan: e.target.value })}
                    />
                  )}
                </Field>
              </div>
              {final && data && (
                <Field id="alasan-bayar" label="Alasan perubahan" error={err.alasan}>
                  {(a) => (
                    <Textarea
                      {...a}
                      rows={2}
                      maxLength={500}
                      value={alasan}
                      onChange={(e) => setAlasan(e.target.value)}
                    />
                  )}
                </Field>
              )}
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Batal
                </Button>
              </DialogClose>
              <Button type="submit" variant="primary" loading={sibuk}>
                <Save /> Simpan pembayaran
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {riwayat.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <h4 className="text-caption font-medium text-muted-foreground">Riwayat perubahan setelah finalisasi</h4>
          <ul className="flex flex-col gap-2 text-body" aria-label="Riwayat perubahan pembayaran">
            {riwayat.map((r) => (
              <li key={r.id} className="rounded-field bg-surface-subtle p-3">
                <p>
                  {r.nominalSebelum === null ? "Belum diisi" : formatRupiah(r.nominalSebelum)} →{" "}
                  {r.nominalSesudah === null ? "Dihapus" : formatRupiah(r.nominalSesudah)}
                </p>
                <p className="text-caption text-muted-foreground">
                  {formatTanggal(new Date(r.dibuatAt), zona, "panjang")} {formatJam(new Date(r.dibuatAt), zona)} ·
                  Alasan: {r.alasan}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Dialog open={hapus} onOpenChange={setHapus}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Hapus catatan pembayaran?</DialogTitle>
            <DialogDescription>Pembayaran kunjungan ini akan kembali berstatus belum diisi.</DialogDescription>
          </DialogHeader>
          {final && (
            <DialogBody>
              <Field id="alasan-hapus-bayar" label="Alasan" error={err.alasan}>
                {(a) => (
                  <Textarea
                    {...a}
                    rows={2}
                    maxLength={500}
                    value={alasan}
                    onChange={(e) => setAlasan(e.target.value)}
                  />
                )}
              </Field>
            </DialogBody>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" autoFocus>
                Batal
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              loading={sibuk}
              onClick={() =>
                mulai(async () => {
                  const r = await aksiHapusPembayaran(pemeriksaanId, data?.revisi ?? 0, final ? alasan : null);
                  if (r.ok) {
                    setData(null);
                    setHapus(false);
                    toast.success("Catatan pembayaran dihapus");
                    if (final) router.refresh();
                  } else {
                    setErr(r.fieldErrors ?? {});
                    toast.error(r.error ?? "Pembayaran gagal dihapus");
                  }
                })
              }
            >
              Hapus pembayaran
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

async function cetakOtomatis(pemeriksaanId: string) {
  const j = window.brinadental;
  if (!j?.printer || !j.dokumen) return;
  try {
    const p = await j.printer.pengaturan();
    if (!p.otomatis) return;
    const r = await j.dokumen.cetakLangsung(
      jalurDokumen("pembayaran", pemeriksaanId, null, p.ukuran),
      "Bukti-pembayaran.pdf",
    );
    if (r.ok) {
      await aksiCatatDokumen("pembayaran", pemeriksaanId, "cetak", null);
      toast.success(`Bukti pembayaran dicetak ke ${r.perangkat ?? "printer bawaan"}`);
    } else {
      toast.error(
        `Bukti pembayaran belum tercetak${r.alasan ? `: ${r.alasan}` : ""}. Cetak ulang dari tombol Cetak bukti.`,
      );
    }
  } catch {
    toast.error("Bukti pembayaran belum tercetak. Cetak ulang dari tombol Cetak bukti.");
  }
}
