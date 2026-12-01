"use client";

import { RadioGroup as RadioPrimitive } from "radix-ui";
import { Pencil, Plus, Printer, RefreshCw, Save, Trash2, Wallet, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { aksiCatatDokumen } from "@/app/(app)/cetak/actions";
import { aksiHapusPembayaran, aksiSimpanPembayaran } from "@/app/(app)/rekam-medis/pengesahan-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { pilihan, pilihanRadix } from "@/components/ui/pilihan";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { jalurDokumen, jalurPratinjau } from "@/lib/dokumen";
import { formatAngka, formatRupiah, parseRupiah } from "@/lib/format";
import {
  hitungTagihan,
  JENIS_TAMBAHAN,
  LABEL_JENIS_ITEM,
  LABEL_METODE,
  LABEL_STATUS_BAYAR,
  METODE_BAYAR,
  type JenisItem,
  type MetodeBayar,
  type StatusBayar,
} from "@/lib/tagihan";
import { formatJam, formatTanggal, tanggalKey, type ZonaPraktik } from "@/lib/time";
import type { MasterTindakanItem } from "@/server/master/tindakan";
import type { DataPembayaran, RevisiPembayaran } from "@/server/pembayaran/service";
import type { TindakanWorkspace } from "./tipe";

let urut = 0;
const kunciBaru = () => `item-${Date.now()}-${urut++}`;

type BarisForm = {
  kunci: string;
  jenis: JenisItem;
  masterTindakanId: number | null;
  nama: string;
  jumlah: string;
  tarif: string;
  tarifMaster: number | null;
};

type FormTagihan = {
  item: BarisForm[];
  potonganAktif: boolean;
  potonganJenis: "NOMINAL" | "PERSEN";
  potonganNilai: string;
  potonganAlasan: string;
  metode: MetodeBayar | null;
  metodeKeterangan: string;
  uangDiterima: string;
  tanggalBayar: string | null;
  catatan: string;
};

const NADA_STATUS: Record<StatusBayar, "success" | "warning" | "danger" | "neutral"> = {
  LUNAS: "success",
  SEBAGIAN: "warning",
  BELUM_DIBAYAR: "danger",
  TANPA_BIAYA: "neutral",
  TERCATAT: "neutral",
};

function angka(v: string) {
  const n = parseRupiah(v);
  return n === null ? null : Number(n);
}

function rupiahInput(n: number | null) {
  return n === null ? "" : formatAngka(n);
}

/** Baris tindakan dari pemeriksaan. Tarif yang sudah pernah diisi untuk tindakan yang sama dipertahankan. */
function dariTindakan(tindakan: TindakanWorkspace[], master: MasterTindakanItem[], lama: BarisForm[]): BarisForm[] {
  const tarifMaster = new Map(master.map((m) => [m.id, m.tarif]));
  const sisa = lama.filter((b) => b.jenis === "TINDAKAN");
  return tindakan
    .filter((t) => t.nama.trim())
    .map((t) => {
      const i = sisa.findIndex((b) => b.nama === t.nama && b.masterTindakanId === t.masterTindakanId);
      const cocok = i >= 0 ? sisa.splice(i, 1)[0] : null;
      const tm = t.masterTindakanId ? (tarifMaster.get(t.masterTindakanId) ?? null) : null;
      return {
        kunci: cocok?.kunci ?? kunciBaru(),
        jenis: "TINDAKAN" as const,
        masterTindakanId: t.masterTindakanId,
        nama: t.nama.trim(),
        jumlah: String(t.jumlah),
        tarif: cocok?.tarif ?? rupiahInput(tm),
        tarifMaster: tm,
      };
    });
}

function tindakanBerubah(tindakan: TindakanWorkspace[], data: DataPembayaran | null) {
  if (!data?.tagihan) return false;
  const a = data.tagihan.item.filter((i) => i.jenis === "TINDAKAN").map((i) => `${i.nama}|${i.jumlah}`);
  const b = tindakan.filter((t) => t.nama.trim()).map((t) => `${t.nama.trim()}|${t.jumlah}`);
  return a.join("\n") !== b.join("\n");
}

function formAwal(
  data: DataPembayaran | null,
  tindakan: TindakanWorkspace[],
  master: MasterTindakanItem[],
  zona: ZonaPraktik,
): FormTagihan {
  const t = data?.tagihan;
  const lama: BarisForm[] =
    t?.item.map((i) => ({
      kunci: kunciBaru(),
      jenis: i.jenis,
      masterTindakanId: i.masterTindakanId,
      nama: i.nama,
      jumlah: String(i.jumlah),
      tarif: formatAngka(i.tarif),
      tarifMaster: i.tarifMaster,
    })) ?? [];
  return {
    item: [...dariTindakan(tindakan, master, lama), ...lama.filter((b) => b.jenis !== "TINDAKAN")],
    potonganAktif: !!t?.potongan,
    potonganJenis: t?.potongan?.jenis ?? "NOMINAL",
    potonganNilai: t?.potongan ? formatAngka(t.potongan.nilai) : "",
    potonganAlasan: t?.potongan?.alasan ?? "",
    metode: data?.metode ?? null,
    metodeKeterangan: data?.metodeKeterangan ?? "",
    uangDiterima: data ? formatAngka(t?.uangDiterima ?? data.nominal) : "",
    tanggalBayar: data?.tanggalBayar ?? tanggalKey(new Date(), zona),
    catatan: data?.catatan ?? "",
  };
}

function hitungForm(f: FormTagihan) {
  return hitungTagihan(
    f.item.map((i) => ({ jumlah: angka(i.jumlah) ?? 0, tarif: angka(i.tarif) ?? 0 })),
    f.potonganAktif && f.potonganNilai ? { jenis: f.potonganJenis, nilai: angka(f.potonganNilai) ?? 0 } : null,
    angka(f.uangDiterima) ?? 0,
  );
}

export function PanelPembayaran({
  pemeriksaanId,
  awal,
  riwayatAwal,
  statusPemeriksaan,
  zona,
  onKotor,
  tindakan,
  master,
}: {
  pemeriksaanId: string;
  awal: DataPembayaran | null;
  riwayatAwal: RevisiPembayaran[];
  statusPemeriksaan: string;
  zona: ZonaPraktik;
  onKotor: (kotor: boolean) => void;
  tindakan: TindakanWorkspace[];
  master: MasterTindakanItem[];
}) {
  const [data, setData] = React.useState(awal);
  const router = useRouter();
  const [form, setForm] = React.useState<FormTagihan | null>(null);
  const [alasan, setAlasan] = React.useState("");
  const [err, setErr] = React.useState<Record<string, string>>({});
  const [hapus, setHapus] = React.useState(false);
  const [sibuk, mulai] = React.useTransition();
  const final = statusPemeriksaan === "FINAL";
  const batal = statusPemeriksaan === "BATAL";
  const berubah = tindakanBerubah(tindakan, data);

  React.useEffect(() => {
    onKotor(form !== null);
    return () => onKotor(false);
  }, [form, onKotor]);

  const buka = () => {
    setForm(formAwal(data, tindakan, master, zona));
    setAlasan("");
    setErr({});
  };

  const simpan = (f: FormTagihan) =>
    mulai(async () => {
      const r = await aksiSimpanPembayaran(
        pemeriksaanId,
        data?.revisi ?? 0,
        {
          item: f.item.map((i) => ({
            jenis: i.jenis,
            masterTindakanId: i.masterTindakanId,
            nama: i.nama,
            jumlah: i.jumlah,
            tarif: i.tarif,
          })),
          potongan: f.potonganAktif
            ? { jenis: f.potonganJenis, nilai: f.potonganNilai, alasan: f.potonganAlasan }
            : null,
          metode: f.metode ?? ("" as MetodeBayar),
          metodeKeterangan: f.metodeKeterangan,
          uangDiterima: f.uangDiterima,
          tanggalBayar: f.tanggalBayar ?? "",
          catatan: f.catatan,
        },
        final && data ? alasan : null,
      );
      if (r.ok && r.pembayaran) {
        const baru = !data;
        setData(r.pembayaran);
        setForm(null);
        toast.success(baru ? `Pembayaran ${r.pembayaran.nomorTransaksi} dicatat` : "Pembayaran diperbarui");
        if (baru) void cetakOtomatis(pemeriksaanId);
        if (final && data) router.refresh();
      } else {
        setErr(r.fieldErrors ?? {});
        toast.error(r.error ?? "Pembayaran gagal disimpan");
      }
    });

  return (
    <section
      aria-labelledby="judul-pembayaran"
      className="flex flex-col gap-5 rounded-panel border border-border bg-surface p-5"
      data-pembayaran
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 id="judul-pembayaran" className="text-panel font-semibold">
          Pembayaran kunjungan
        </h3>
        {data && (
          <Badge tone={NADA_STATUS[data.status]} titik data-status-bayar={data.status}>
            {LABEL_STATUS_BAYAR[data.status]}
          </Badge>
        )}
        {!batal && !form && (
          <div className="ml-auto flex flex-wrap gap-2">
            <Button type="button" variant={data ? "outline" : "primary"} size="sm" onClick={buka}>
              {data ? <Pencil /> : <Wallet />}{" "}
              {data ? (data.tagihan ? "Ubah tagihan" : "Lengkapi rincian") : "Buat tagihan"}
            </Button>
            {data && (
              <Button asChild variant="outline" size="sm">
                <Link href={jalurPratinjau("pembayaran", pemeriksaanId)}>
                  <Printer /> Cetak struk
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

      {form ? (
        <EditorTagihan
          form={form}
          setForm={setForm}
          err={err}
          tindakan={tindakan}
          master={master}
          perluAlasan={final && !!data}
          alasan={alasan}
          setAlasan={setAlasan}
          sibuk={sibuk}
          baru={!data}
          onBatal={() => setForm(null)}
          onSimpan={() => simpan(form)}
        />
      ) : data ? (
        <>
          {berubah && !batal && (
            <Alert
              tone="warning"
              title="Tindakan kunjungan berubah sejak tagihan dicatat"
              action={
                <Button type="button" variant="outline" size="sm" onClick={buka}>
                  <RefreshCw /> Sesuaikan tagihan
                </Button>
              }
            >
              Tagihan tersimpan tidak ikut berubah. Sesuaikan agar rincian sama dengan tindakan yang dilakukan.
            </Alert>
          )}
          <RingkasanTersimpan data={data} zona={zona} />
        </>
      ) : (
        <div className="flex flex-col gap-1 rounded-[16px] border border-dashed border-border px-5 py-6" data-nominal>
          <p className="text-body font-medium">Belum ada tagihan</p>
          <p className="text-body text-muted-foreground">
            {tindakan.length > 0
              ? `${tindakan.length} tindakan dari pemeriksaan ini akan masuk ke rincian, dengan tarif dari Data Master bila tersedia`
              : "Tambahkan tindakan di atas, atau buat tagihan untuk biaya tambahan saja"}
          </p>
        </div>
      )}

      {riwayatAwal.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <h4 className="text-caption font-medium text-muted-foreground">Riwayat perubahan setelah finalisasi</h4>
          <ul className="flex flex-col gap-2 text-body" aria-label="Riwayat perubahan pembayaran">
            {riwayatAwal.map((r) => (
              <li key={r.id} className="rounded-field bg-surface-subtle p-3">
                <p className="tabular">
                  {r.nominalSebelum === null ? "Belum diisi" : `Dibayar ${formatRupiah(r.nominalSebelum)}`}
                  {r.totalSebelum !== null && ` dari ${formatRupiah(r.totalSebelum)}`} →{" "}
                  {r.nominalSesudah === null ? "Dihapus" : `Dibayar ${formatRupiah(r.nominalSesudah)}`}
                  {r.totalSesudah !== null && ` dari ${formatRupiah(r.totalSesudah)}`}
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
            <DialogTitle>Hapus pembayaran {data?.nomorTransaksi}?</DialogTitle>
            <DialogDescription>
              Tagihan dan pembayaran kunjungan ini kembali kosong. Nomor transaksinya tidak dipakai ulang.
            </DialogDescription>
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
                    toast.success("Pembayaran dihapus");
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

function Baris({
  label,
  nilai,
  kuat,
  redup,
  className,
  ...props
}: {
  label: React.ReactNode;
  nilai: React.ReactNode;
  kuat?: boolean;
  redup?: boolean;
  className?: string;
} & React.ComponentProps<"div">) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", className)} {...props}>
      <dt className={cn(redup ? "text-muted-foreground" : "text-foreground")}>{label}</dt>
      <dd className={cn("tabular text-right", kuat && "font-semibold")}>{nilai}</dd>
    </div>
  );
}

/** Garis putus-putus seperti sobekan struk, memisahkan rincian dari total. */
function GarisStruk() {
  return <div aria-hidden className="my-1 border-t border-dashed border-control-border" />;
}

function RingkasanTersimpan({ data, zona }: { data: DataPembayaran; zona: ZonaPraktik }) {
  const t = data.tagihan;
  const meta = [
    formatTanggal(new Date(`${data.tanggalBayar}T12:00:00Z`), zona, "panjang"),
    data.metode
      ? data.metode === "LAINNYA" && data.metodeKeterangan
        ? data.metodeKeterangan
        : LABEL_METODE[data.metode]
      : null,
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-4">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body text-muted-foreground">
        <span className="font-mono text-foreground" data-nomor-transaksi>
          {data.nomorTransaksi}
        </span>
        {meta.map((m) => (
          <span key={m} className="before:mr-3 before:content-['·']">
            {m}
          </span>
        ))}
      </p>
      {t ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <ul
            className="flex flex-col divide-y divide-border rounded-[16px] border border-border"
            aria-label="Rincian tagihan"
          >
            {t.item.length === 0 ? (
              <li className="px-4 py-3 text-body text-muted-foreground">Tidak ada rincian biaya</li>
            ) : (
              t.item.map((i, n) => (
                <li key={n} className="flex items-baseline gap-4 px-4 py-3 text-body" data-item-tagihan={i.jenis}>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{i.nama}</p>
                    <p className="text-caption text-muted-foreground tabular">
                      {i.jenis !== "TINDAKAN" && `${LABEL_JENIS_ITEM[i.jenis]} · `}
                      {i.jumlah} × {formatRupiah(i.tarif)}
                      {i.tarifMaster !== null &&
                        i.tarifMaster !== i.tarif &&
                        ` · master ${formatRupiah(i.tarifMaster)}`}
                    </p>
                  </div>
                  <span className="tabular">{formatRupiah(i.subtotal)}</span>
                </li>
              ))
            )}
          </ul>
          <dl className="flex flex-col gap-2 rounded-[16px] bg-surface-subtle p-4 text-body" data-ringkasan-tagihan>
            <Baris label="Subtotal" nilai={formatRupiah(t.subtotal)} redup />
            {t.potongan && (
              <Baris
                label={
                  <span>
                    Pengurangan{t.potongan.jenis === "PERSEN" ? ` ${t.potongan.nilai}%` : ""}
                    <span className="block text-caption text-muted-foreground">{t.potongan.alasan}</span>
                  </span>
                }
                nilai={`−${formatRupiah(t.potongan.rupiah)}`}
                redup
              />
            )}
            <GarisStruk />
            <Baris
              label="Total tagihan"
              nilai={<span className="text-section">{formatRupiah(t.total)}</span>}
              kuat
              data-total
            />
            <Baris
              label={data.metode === "TUNAI" ? "Uang diterima" : "Dibayar"}
              nilai={formatRupiah(t.uangDiterima)}
              data-nominal
              redup
            />
            {t.kembalian > 0 && <Baris label="Kembalian" nilai={formatRupiah(t.kembalian)} redup />}
            {t.sisa > 0 && (
              <Baris label="Sisa pembayaran" nilai={formatRupiah(t.sisa)} className="text-warning" kuat data-sisa />
            )}
          </dl>
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded-[16px] bg-surface-subtle p-4 text-body">
          <Baris
            label="Nominal tercatat"
            nilai={<span className="text-section">{formatRupiah(data.nominal)}</span>}
            kuat
            data-nominal
          />
          <p className="text-caption text-muted-foreground">
            Dicatat sebelum rincian tagihan tersedia, jadi tidak ada subtotal atau status lunas. Lengkapi rincian bila
            perlu.
          </p>
        </div>
      )}
      {data.catatan && (
        <p className="text-body">
          <span className="text-muted-foreground">Catatan </span>
          <span className="whitespace-pre-wrap">{data.catatan}</span>
        </p>
      )}
    </div>
  );
}

function EditorTagihan({
  form: f,
  setForm,
  err,
  tindakan,
  master,
  perluAlasan,
  alasan,
  setAlasan,
  sibuk,
  baru,
  onBatal,
  onSimpan,
}: {
  form: FormTagihan;
  setForm: React.Dispatch<React.SetStateAction<FormTagihan | null>>;
  err: Record<string, string>;
  tindakan: TindakanWorkspace[];
  master: MasterTindakanItem[];
  perluAlasan: boolean;
  alasan: string;
  setAlasan: (v: string) => void;
  sibuk: boolean;
  baru: boolean;
  onBatal: () => void;
  onSimpan: () => void;
}) {
  const ubah = (p: Partial<FormTagihan>) => setForm((v) => (v ? { ...v, ...p } : v));
  const ubahItem = (kunci: string, p: Partial<BarisForm>) =>
    setForm((v) => (v ? { ...v, item: v.item.map((i) => (i.kunci === kunci ? { ...i, ...p } : i)) } : v));
  const h = hitungForm(f);
  const daftarTindakan = f.item.filter((i) => i.jenis === "TINDAKAN");
  const tambahan = f.item.filter((i) => i.jenis !== "TINDAKAN");
  const segar = dariTindakan(tindakan, master, daftarTindakan);
  const perluSegar =
    segar.map((i) => `${i.nama}|${i.jumlah}`).join("\n") !==
    daftarTindakan.map((i) => `${i.nama}|${i.jumlah}`).join("\n");
  const tunai = f.metode === "TUNAI";
  const indeks = (kunci: string) => f.item.findIndex((i) => i.kunci === kunci);
  const galat = (kunci: string, kolom: string) => err[`item.${indeks(kunci)}.${kolom}`];

  const pilihMetode = (m: MetodeBayar) => {
    const uang = angka(f.uangDiterima);
    ubah({
      metode: m,
      uangDiterima: m !== "TUNAI" && (uang === null || uang > h.total) ? formatAngka(h.total) : f.uangDiterima,
    });
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSimpan();
      }}
      className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]"
      data-editor-tagihan
    >
      <div className="flex min-w-0 flex-col gap-4">
        <div className="overflow-x-auto rounded-[16px] border border-border">
          <table className="w-full min-w-[680px] table-fixed text-body">
            <colgroup>
              <col />
              <col className="w-20" />
              <col className="w-36" />
              <col className="w-32" />
              <col className="w-12" />
            </colgroup>
            <thead>
              <tr className="border-b border-border text-left text-caption text-muted-foreground">
                <th className="px-4 py-2.5 font-medium">Rincian</th>
                <th className="px-2 py-2.5 text-right font-medium">Jumlah</th>
                <th className="px-2 py-2.5 text-right font-medium">Tarif (Rp)</th>
                <th className="px-4 py-2.5 text-right font-medium">Subtotal</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {f.item.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-4 text-muted-foreground">
                    Belum ada rincian. Tambahkan tindakan pada pemeriksaan atau biaya tambahan di bawah.
                  </td>
                </tr>
              )}
              {daftarTindakan.map((i) => {
                const sub = (angka(i.jumlah) ?? 0) * (angka(i.tarif) ?? 0);
                const tarif = angka(i.tarif);
                return (
                  <tr key={i.kunci} className="align-top" data-baris-tagihan="TINDAKAN">
                    <td className="px-4 py-3">
                      <p className="font-medium">{i.nama}</p>
                      <p className="text-caption text-muted-foreground">
                        {i.tarifMaster === null
                          ? "Dari pemeriksaan · tarif master belum diisi"
                          : tarif !== null && tarif !== i.tarifMaster
                            ? `Disesuaikan dari master ${formatRupiah(i.tarifMaster)}`
                            : "Dari pemeriksaan · tarif master"}
                      </p>
                    </td>
                    <td className="px-2 py-3 text-right tabular">{i.jumlah}</td>
                    <td className="px-2 py-2">
                      <InputRupiah
                        id={`tarif-${i.kunci}`}
                        label={`Tarif ${i.nama}`}
                        value={i.tarif}
                        error={galat(i.kunci, "tarif")}
                        onChange={(v) => ubahItem(i.kunci, { tarif: v })}
                      />
                    </td>
                    <td className="px-4 py-3 text-right tabular">{formatRupiah(sub)}</td>
                    <td />
                  </tr>
                );
              })}
              {tambahan.map((i) => {
                const sub = (angka(i.jumlah) ?? 0) * (angka(i.tarif) ?? 0);
                return (
                  <tr key={i.kunci} className="align-top" data-baris-tagihan={i.jenis}>
                    <td className="px-4 py-2">
                      <div className="flex gap-2">
                        <Select
                          aria-label="Jenis biaya"
                          className="h-9 w-32 shrink-0"
                          value={i.jenis}
                          onValueChange={(v) => ubahItem(i.kunci, { jenis: v as JenisItem })}
                          options={JENIS_TAMBAHAN.map((j) => ({ value: j, label: LABEL_JENIS_ITEM[j] }))}
                        />
                        <Input
                          aria-label="Nama biaya"
                          aria-invalid={!!galat(i.kunci, "nama")}
                          placeholder="Nama obat, bahan, atau biaya"
                          className="h-9"
                          maxLength={200}
                          value={i.nama}
                          onChange={(e) => ubahItem(i.kunci, { nama: e.target.value })}
                        />
                      </div>
                      {galat(i.kunci, "nama") && (
                        <p className="mt-1 text-caption text-danger">{galat(i.kunci, "nama")}</p>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      <Input
                        aria-label={`Jumlah ${i.nama || "biaya"}`}
                        aria-invalid={!!galat(i.kunci, "jumlah")}
                        inputMode="numeric"
                        className="h-9 text-right tabular"
                        maxLength={3}
                        value={i.jumlah}
                        onChange={(e) => ubahItem(i.kunci, { jumlah: e.target.value })}
                      />
                      {galat(i.kunci, "jumlah") && (
                        <p className="mt-1 text-caption text-danger">{galat(i.kunci, "jumlah")}</p>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      <InputRupiah
                        id={`tarif-${i.kunci}`}
                        label={`Tarif ${i.nama || "biaya"}`}
                        value={i.tarif}
                        error={galat(i.kunci, "tarif")}
                        onChange={(v) => ubahItem(i.kunci, { tarif: v })}
                      />
                    </td>
                    <td className="px-4 py-3 text-right tabular">{formatRupiah(sub)}</td>
                    <td className="py-2 pr-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Hapus ${i.nama || "biaya tambahan"}`}
                        onClick={() =>
                          setForm((v) => (v ? { ...v, item: v.item.filter((x) => x.kunci !== i.kunci) } : v))
                        }
                      >
                        <X />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setForm((v) =>
                v
                  ? {
                      ...v,
                      item: [
                        ...v.item,
                        {
                          kunci: kunciBaru(),
                          jenis: "OBAT",
                          masterTindakanId: null,
                          nama: "",
                          jumlah: "1",
                          tarif: "",
                          tarifMaster: null,
                        },
                      ],
                    }
                  : v,
              )
            }
          >
            <Plus /> Biaya tambahan
          </Button>
          {perluSegar && (
            <Button type="button" variant="ghost" size="sm" onClick={() => ubah({ item: [...segar, ...tambahan] })}>
              <RefreshCw /> Samakan dengan tindakan
            </Button>
          )}
        </div>
        {err.item && <p className="text-body text-danger">{err.item}</p>}
        {perluAlasan && (
          <Alert tone="info" title="Pemeriksaan sudah final">
            Perubahan tagihan dicatat bersama alasannya dan tidak mengubah isi rekam medis.
          </Alert>
        )}
      </div>

      <aside className="flex flex-col gap-4 rounded-[16px] bg-surface-subtle p-4 xl:sticky xl:top-4 xl:self-start">
        <dl className="flex flex-col gap-2 text-body">
          <Baris label="Subtotal" nilai={formatRupiah(h.subtotal)} redup data-subtotal />
          {f.potonganAktif ? (
            <div className="flex flex-col gap-2 rounded-field border border-border bg-surface p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-body font-medium">Pengurangan</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Hapus pengurangan"
                  onClick={() => ubah({ potonganAktif: false, potonganNilai: "", potonganAlasan: "" })}
                >
                  <X />
                </Button>
              </div>
              <div className="flex gap-2">
                <Segmen
                  label="Jenis pengurangan"
                  value={f.potonganJenis}
                  onChange={(v) => ubah({ potonganJenis: v as "NOMINAL" | "PERSEN", potonganNilai: "" })}
                  options={[
                    { value: "NOMINAL", label: "Rp" },
                    { value: "PERSEN", label: "%" },
                  ]}
                />
                <Input
                  aria-label={f.potonganJenis === "PERSEN" ? "Persentase pengurangan" : "Nominal pengurangan"}
                  aria-invalid={!!err["potongan.nilai"]}
                  inputMode="numeric"
                  className="h-9 text-right tabular"
                  maxLength={f.potonganJenis === "PERSEN" ? 3 : 20}
                  value={f.potonganNilai}
                  onChange={(e) => ubah({ potonganNilai: e.target.value })}
                  onBlur={() => {
                    const n = angka(f.potonganNilai);
                    if (n !== null && f.potonganJenis === "NOMINAL") ubah({ potonganNilai: formatAngka(n) });
                  }}
                />
              </div>
              {err["potongan.nilai"] && <p className="text-caption text-danger">{err["potongan.nilai"]}</p>}
              <Input
                aria-label="Alasan pengurangan"
                aria-invalid={!!err["potongan.alasan"]}
                placeholder="Alasan, misalnya pasien keluarga staf"
                className="h-9"
                maxLength={200}
                value={f.potonganAlasan}
                onChange={(e) => ubah({ potonganAlasan: e.target.value })}
              />
              {err["potongan.alasan"] && <p className="text-caption text-danger">{err["potongan.alasan"]}</p>}
              <Baris label="Dikurangi" nilai={`−${formatRupiah(h.potongan)}`} redup />
            </div>
          ) : (
            <button
              type="button"
              className="self-start text-body text-primary-text underline-offset-4 hover:underline"
              onClick={() => ubah({ potonganAktif: true })}
            >
              Tambah pengurangan
            </button>
          )}
          <GarisStruk />
          <Baris
            label="Total tagihan"
            nilai={<span className="text-section">{formatRupiah(h.total)}</span>}
            kuat
            data-total
          />
        </dl>

        <div className="flex flex-col gap-2">
          <span id="label-metode" className="text-body font-medium">
            Metode pembayaran
          </span>
          <RadioPrimitive.Root
            aria-labelledby="label-metode"
            value={f.metode ?? ""}
            onValueChange={(v) => pilihMetode(v as MetodeBayar)}
            className="grid grid-cols-3 gap-1.5"
          >
            {METODE_BAYAR.map((m) => (
              <RadioPrimitive.Item
                key={m}
                value={m}
                className={cn("h-9 rounded-field px-2 text-caption font-medium", pilihan, pilihanRadix)}
              >
                {m === "TRANSFER" ? "Transfer" : m === "DEBIT" ? "Debit" : LABEL_METODE[m]}
              </RadioPrimitive.Item>
            ))}
          </RadioPrimitive.Root>
          {err.metode && <p className="text-caption text-danger">{err.metode}</p>}
          {f.metode === "LAINNYA" && (
            <Input
              aria-label="Keterangan metode"
              aria-invalid={!!err.metodeKeterangan}
              placeholder="Misalnya dompet digital"
              className="h-9"
              maxLength={100}
              value={f.metodeKeterangan}
              onChange={(e) => ubah({ metodeKeterangan: e.target.value })}
            />
          )}
          {err.metodeKeterangan && <p className="text-caption text-danger">{err.metodeKeterangan}</p>}
        </div>

        <Field
          id="uang-diterima"
          label={tunai ? "Uang diterima (Rp)" : "Nominal dibayar (Rp)"}
          error={err.uangDiterima}
        >
          {(a) => (
            <div className="flex gap-2">
              <Input
                {...a}
                inputMode="numeric"
                className="text-right tabular"
                maxLength={20}
                value={f.uangDiterima}
                onChange={(e) => ubah({ uangDiterima: e.target.value })}
                onBlur={() => {
                  const n = angka(f.uangDiterima);
                  if (n !== null) ubah({ uangDiterima: formatAngka(n) });
                }}
              />
              <Button type="button" variant="outline" onClick={() => ubah({ uangDiterima: formatAngka(h.total) })}>
                Uang pas
              </Button>
            </div>
          )}
        </Field>
        <dl className="flex flex-col gap-2 text-body" aria-live="polite">
          {h.kembalian > 0 && <Baris label="Kembalian" nilai={formatRupiah(h.kembalian)} kuat data-kembalian />}
          {h.sisa > 0 && f.uangDiterima !== "" && (
            <Baris label="Sisa pembayaran" nilai={formatRupiah(h.sisa)} className="text-warning" kuat data-sisa />
          )}
          <Baris
            label="Status"
            nilai={
              <Badge tone={NADA_STATUS[h.status]} titik>
                {f.uangDiterima === "" ? "Belum diisi" : LABEL_STATUS_BAYAR[h.status]}
              </Badge>
            }
            redup
          />
        </dl>

        <div className="grid gap-3 border-t border-border pt-4">
          <Field id="tanggal-bayar" label="Tanggal bayar" error={err.tanggalBayar}>
            {(a) => <DateInput {...a} value={f.tanggalBayar} onValueChange={(v) => ubah({ tanggalBayar: v })} />}
          </Field>
          <Field id="catatan-bayar" label="Catatan" optional error={err.catatan}>
            {(a) => (
              <Input {...a} value={f.catatan} maxLength={500} onChange={(e) => ubah({ catatan: e.target.value })} />
            )}
          </Field>
          {perluAlasan && (
            <Field id="alasan-bayar" label="Alasan perubahan" error={err.alasan}>
              {(a) => (
                <Textarea {...a} rows={2} maxLength={500} value={alasan} onChange={(e) => setAlasan(e.target.value)} />
              )}
            </Field>
          )}
        </div>

        <div className="flex gap-2">
          <Button type="button" variant="outline" className="flex-1" onClick={onBatal} disabled={sibuk}>
            Batal
          </Button>
          <Button type="submit" variant="primary" className="flex-1" loading={sibuk}>
            <Save /> {baru ? "Simpan pembayaran" : "Simpan perubahan"}
          </Button>
        </div>
      </aside>
    </form>
  );
}

function InputRupiah({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  error?: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <Input
        id={id}
        aria-label={label}
        aria-invalid={!!error}
        inputMode="numeric"
        placeholder="0"
        className="h-9 text-right tabular"
        maxLength={20}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          const n = angka(value);
          if (n !== null) onChange(formatAngka(n));
        }}
      />
      {error && <p className="mt-1 text-right text-caption text-danger">{error}</p>}
    </div>
  );
}

function Segmen({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <RadioPrimitive.Root aria-label={label} value={value} onValueChange={onChange} className="flex shrink-0 gap-1">
      {options.map((o) => (
        <RadioPrimitive.Item
          key={o.value}
          value={o.value}
          className={cn("h-9 w-10 rounded-field text-caption font-medium", pilihan, pilihanRadix)}
        >
          {o.label}
        </RadioPrimitive.Item>
      ))}
    </RadioPrimitive.Root>
  );
}

export async function cetakOtomatis(pemeriksaanId: string) {
  const j = window.brinadental;
  if (!j?.printer || !j.dokumen) return;
  try {
    const p = await j.printer.pengaturan();
    if (!p.otomatis) return;
    const r = await j.dokumen.cetakLangsung(jalurDokumen("pembayaran", pemeriksaanId, null, p.ukuran), "Struk.pdf");
    if (r.ok) {
      await aksiCatatDokumen("pembayaran", pemeriksaanId, "cetak", null);
      toast.success(`Struk dicetak ke ${r.perangkat ?? "printer bawaan"}`);
    } else {
      toast.error(`Struk belum tercetak${r.alasan ? `: ${r.alasan}` : ""}. Cetak ulang dari tombol Cetak struk.`);
    }
  } catch {
    toast.error("Struk belum tercetak. Cetak ulang dari tombol Cetak struk.");
  }
}
