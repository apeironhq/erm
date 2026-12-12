"use client";

import {
  Eye,
  Minus,
  Pencil,
  Percent,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Save,
  StickyNote,
  Trash2,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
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
    metode: data ? data.metode : "TUNAI",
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
  kunjungan,
}: {
  pemeriksaanId: string;
  awal: DataPembayaran | null;
  riwayatAwal: RevisiPembayaran[];
  statusPemeriksaan: string;
  zona: ZonaPraktik;
  onKotor: (kotor: boolean) => void;
  tindakan: TindakanWorkspace[];
  master: MasterTindakanItem[];
  kunjungan: InfoKunjungan;
}) {
  const [data, setData] = React.useState(awal);
  const router = useRouter();
  const [form, setForm] = React.useState<FormTagihan | null>(null);
  const [alasan, setAlasan] = React.useState("");
  const [err, setErr] = React.useState<Record<string, string>>({});
  const [hapus, setHapus] = React.useState(false);
  const [lihat, setLihat] = React.useState(false);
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
        {!batal && (
          <div className="ml-auto flex flex-wrap gap-2">
            {data ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Lihat rincian tagihan"
                  title="Lihat rincian tagihan"
                  onClick={() => setLihat(true)}
                >
                  <Eye />
                </Button>
                <Button type="button" variant="outline" onClick={buka}>
                  <Pencil /> {data.tagihan ? "Ubah tagihan" : "Lengkapi rincian"}
                </Button>
                <Button asChild variant="outline">
                  <Link href={jalurPratinjau("pembayaran", pemeriksaanId)}>
                    <Printer /> Lihat &amp; cetak struk
                  </Link>
                </Button>
                <Button type="button" variant="ghost" onClick={() => setHapus(true)}>
                  <Trash2 /> Hapus
                </Button>
              </>
            ) : (
              <Button type="button" variant="primary" onClick={buka}>
                <Plus /> Buat tagihan
              </Button>
            )}
          </div>
        )}
      </div>

      <Dialog open={form !== null} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent dismissible={false} className="w-[min(1100px,calc(100vw-32px))]">
          {form && (
            <EditorTagihan
              form={form}
              setForm={setForm}
              err={err}
              tindakan={tindakan}
              master={master}
              kunjungan={kunjungan}
              zona={zona}
              perluAlasan={final && !!data}
              alasan={alasan}
              setAlasan={setAlasan}
              sibuk={sibuk}
              baru={!data}
              onBatal={() => setForm(null)}
              onSimpan={() => simpan(form)}
            />
          )}
        </DialogContent>
      </Dialog>

      {data ? (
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
          <RingkasanRingkas data={data} zona={zona} />
          <Dialog open={lihat} onOpenChange={setLihat}>
            <DialogContent className="w-[min(1040px,calc(100vw-32px))]">
              <DialogHeader className="flex-row items-center gap-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-primary-fill text-primary-on">
                  <ReceiptText aria-hidden className="size-6" />
                </span>
                <div className="flex min-w-0 flex-col gap-1">
                  <DialogTitle className="flex flex-wrap items-center gap-3 text-section">
                    Rincian tagihan
                    <Badge tone={NADA_STATUS[data.status]} titik>
                      {LABEL_STATUS_BAYAR[data.status]}
                    </Badge>
                  </DialogTitle>
                  <DialogDescription className="font-mono">{data.nomorTransaksi}</DialogDescription>
                </div>
              </DialogHeader>
              <DialogBody data-lihat-tagihan className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                <RingkasanTersimpan data={data} zona={zona} kunjungan={kunjungan} />
              </DialogBody>
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline">
                    Tutup
                  </Button>
                </DialogClose>
                <Button asChild variant="outline">
                  <Link href={jalurPratinjau("pembayaran", pemeriksaanId)}>
                    <Printer /> Lihat &amp; cetak struk
                  </Link>
                </Button>
                {!batal && (
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      setLihat(false);
                      buka();
                    }}
                  >
                    <Pencil /> Ubah tagihan
                  </Button>
                )}
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      ) : (
        <div className="flex flex-col gap-1 rounded-[16px] border border-dashed border-border px-5 py-5" data-nominal>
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

/** Ringkasan satu baris di panel; rincian lengkap dibuka lewat tombol lihat. */
function RingkasanRingkas({ data, zona }: { data: DataPembayaran; zona: ZonaPraktik }) {
  const t = data.tagihan;
  const metode = data.metode
    ? data.metode === "LAINNYA" && data.metodeKeterangan
      ? data.metodeKeterangan
      : LABEL_METODE[data.metode]
    : "Tidak dicatat";
  const kolom: { label: string; nilai: React.ReactNode; attr?: Record<string, string>; kelas?: string }[] = [
    {
      label: "Nomor",
      nilai: (
        <span className="font-mono" data-nomor-transaksi>
          {data.nomorTransaksi}
        </span>
      ),
    },
    {
      label: "Tanggal bayar",
      nilai: formatTanggal(new Date(`${data.tanggalBayar}T12:00:00Z`), zona, "pendek"),
    },
    { label: "Metode", nilai: metode },
    ...(t
      ? [
          {
            label: "Total tagihan",
            nilai: <span className="text-panel font-semibold">{formatRupiah(t.total)}</span>,
            attr: { "data-total": "" },
          },
          {
            label: data.metode === "TUNAI" ? "Uang diterima" : "Dibayar",
            nilai: formatRupiah(t.uangDiterima),
            attr: { "data-nominal": "" },
          },
          ...(t.sisa > 0
            ? [
                {
                  label: "Sisa",
                  nilai: formatRupiah(t.sisa),
                  attr: { "data-sisa": "" },
                  kelas: "text-warning font-semibold",
                },
              ]
            : t.kembalian > 0
              ? [{ label: "Kembalian", nilai: formatRupiah(t.kembalian) }]
              : []),
        ]
      : [
          {
            label: "Nominal tercatat",
            nilai: <span className="text-panel font-semibold">{formatRupiah(data.nominal)}</span>,
            attr: { "data-nominal": "" },
          },
        ]),
  ];
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-2 gap-y-4 rounded-[16px] border border-border py-4 sm:grid-cols-3 xl:flex xl:flex-wrap">
        {kolom.map((k) => (
          <div
            key={k.label}
            className="flex min-w-0 flex-col justify-center gap-1 px-5 xl:min-w-fit xl:flex-1 xl:border-l xl:border-border xl:first:border-l-0"
            {...k.attr}
          >
            <dt className="text-caption text-muted-foreground">{k.label}</dt>
            <dd className={cn("text-body whitespace-nowrap tabular", k.kelas)}>{k.nilai}</dd>
          </div>
        ))}
      </dl>
      {!t && (
        <p className="text-caption text-muted-foreground">
          Dicatat sebelum rincian tagihan tersedia, jadi tidak ada subtotal atau status lunas
        </p>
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

export type InfoKunjungan = { nama: string; nomorRm: string; nomorKunjungan: number; waktuKunjungan: string };

const LABEL_METODE_PENDEK: Record<MetodeBayar, string> = {
  TUNAI: "Tunai",
  TRANSFER: "Transfer bank",
  QRIS: "QRIS",
  DEBIT: "Kartu debit",
  LAINNYA: "Lainnya",
};

function RingkasanTersimpan({
  data,
  zona,
  kunjungan,
}: {
  data: DataPembayaran;
  zona: ZonaPraktik;
  kunjungan: InfoKunjungan;
}) {
  const t = data.tagihan;
  const metode = data.metode
    ? data.metode === "LAINNYA" && data.metodeKeterangan
      ? data.metodeKeterangan
      : LABEL_METODE[data.metode]
    : "Tidak dicatat";
  return (
    <>
      <dl
        className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[16px] border border-border bg-surface px-4 py-3 text-body lg:col-span-2"
        data-meta-pembayaran
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-muted-foreground">
            <UserRound aria-hidden className="size-4" />
          </span>
          <dt className="sr-only">Pasien</dt>
          <dd className="truncate font-semibold">{kunjungan.nama}</dd>
        </div>
        <span aria-hidden className="hidden h-5 w-px bg-border sm:block" />
        <div className="flex gap-2">
          <dt className="text-muted-foreground">No. RM</dt>
          <dd className="font-mono">{kunjungan.nomorRm}</dd>
        </div>
        <span aria-hidden className="hidden h-5 w-px bg-border sm:block" />
        <div className="flex gap-2">
          <dt className="text-muted-foreground">Kunjungan</dt>
          <dd>
            Ke-{kunjungan.nomorKunjungan} · {formatTanggal(new Date(kunjungan.waktuKunjungan), zona, "pendek")}
          </dd>
        </div>
      </dl>

      <div className="flex min-w-0 flex-col gap-4">
        <section aria-labelledby="judul-lihat-rincian" className={kartu}>
          <JudulBagian
            id="judul-lihat-rincian"
            ikon={ReceiptText}
            aksi={t && <span className="text-caption text-muted-foreground tabular">{t.item.length} item</span>}
          >
            Rincian tagihan
          </JudulBagian>
          {t ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] table-fixed text-table" aria-label="Rincian tagihan">
                <colgroup>
                  <col />
                  <col className="w-16" />
                  <col className="w-28" />
                  <col className="w-28" />
                </colgroup>
                <thead>
                  <tr className="text-left text-caption text-muted-foreground">
                    <th className="rounded-l-[10px] bg-surface-subtle px-3 py-2 font-medium">Tindakan / biaya</th>
                    <th className="bg-surface-subtle px-2 py-2 text-center font-medium">Jumlah</th>
                    <th className="bg-surface-subtle px-2 py-2 text-right font-medium">Tarif</th>
                    <th className="rounded-r-[10px] bg-surface-subtle px-3 py-2 text-right font-medium">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {t.item.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-muted-foreground">
                        Tidak ada rincian biaya
                      </td>
                    </tr>
                  ) : (
                    t.item.map((i, n) => (
                      <tr key={n} data-item-tagihan={i.jenis}>
                        <td className="px-3 py-2.5">
                          <p className="font-medium">{i.nama}</p>
                          <p className="text-caption text-muted-foreground">
                            {i.jenis === "TINDAKAN"
                              ? i.tarifMaster !== null && i.tarifMaster !== i.tarif
                                ? `Tindakan · disesuaikan dari ${formatRupiah(i.tarifMaster)}`
                                : "Tindakan"
                              : LABEL_JENIS_ITEM[i.jenis]}
                          </p>
                        </td>
                        <td className="px-2 py-2.5 text-center tabular">{i.jumlah}</td>
                        <td className="px-2 py-2.5 text-right tabular">{formatRupiah(i.tarif)}</td>
                        <td className="px-3 py-2.5 text-right tabular">{formatRupiah(i.subtotal)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-body text-muted-foreground">
              Dicatat sebelum rincian tagihan tersedia, jadi tidak ada subtotal atau status lunas
            </p>
          )}
        </section>
        {data.catatan && (
          <section aria-labelledby="judul-lihat-catatan" className={kartu}>
            <JudulBagian id="judul-lihat-catatan" ikon={StickyNote}>
              Catatan
            </JudulBagian>
            <p className="text-body whitespace-pre-wrap">{data.catatan}</p>
          </section>
        )}
      </div>

      <section aria-labelledby="judul-lihat-ringkasan" className={cn(kartu, "gap-4")} data-ringkasan-tagihan>
        <JudulBagian id="judul-lihat-ringkasan" ikon={Wallet}>
          Ringkasan pembayaran
        </JudulBagian>
        <dl className="flex flex-col gap-2 text-body">
          {t ? (
            <>
              <Baris label="Subtotal" nilai={formatRupiah(t.subtotal)} redup />
              <Baris
                label={`Pengurangan${t.potongan?.jenis === "PERSEN" ? ` (${t.potongan.nilai}%)` : ""}`}
                nilai={t.potongan ? `−${formatRupiah(t.potongan.rupiah)}` : formatRupiah(0)}
                redup
              />
              {t.potongan && <p className="-mt-1 text-caption text-muted-foreground">{t.potongan.alasan}</p>}
              <div
                className="mt-1 flex items-baseline justify-between gap-3 border-t border-dashed border-control-border pt-3"
                data-total
              >
                <dt className="font-medium text-foreground">Total tagihan</dt>
                <dd className="text-section font-semibold text-foreground tabular">{formatRupiah(t.total)}</dd>
              </div>
            </>
          ) : (
            <div className="flex items-baseline justify-between gap-3" data-nominal>
              <dt className="font-medium text-foreground">Nominal tercatat</dt>
              <dd className="text-section font-semibold text-foreground tabular">{formatRupiah(data.nominal)}</dd>
            </div>
          )}
        </dl>
        <dl className="flex flex-col gap-2 border-t border-border pt-4 text-body">
          <Baris label="Metode" nilai={metode} redup />
          <Baris
            label="Tanggal bayar"
            nilai={formatTanggal(new Date(`${data.tanggalBayar}T12:00:00Z`), zona, "pendek")}
            redup
          />
          {t && (
            <Baris
              label={data.metode === "TUNAI" ? "Uang diterima" : "Dibayar"}
              nilai={formatRupiah(t.uangDiterima)}
              redup
            />
          )}
          {t && t.kembalian > 0 && <Baris label="Kembalian" nilai={formatRupiah(t.kembalian)} kuat />}
          {t && t.sisa > 0 && (
            <div className="flex items-baseline justify-between gap-4" data-sisa>
              <dt className="font-medium">Sisa pembayaran</dt>
              <dd className="font-semibold text-warning tabular">{formatRupiah(t.sisa)}</dd>
            </div>
          )}
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Status</dt>
            <dd>
              <Badge tone={NADA_STATUS[data.status]} titik>
                {LABEL_STATUS_BAYAR[data.status]}
              </Badge>
            </dd>
          </div>
        </dl>
      </section>
    </>
  );
}

function JudulBagian({
  id,
  ikon: Ikon,
  children,
  aksi,
}: {
  id: string;
  ikon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  children: React.ReactNode;
  aksi?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-9 items-center gap-2.5">
      <Ikon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <h3 id={id} className="text-panel font-semibold">
        {children}
      </h3>
      {aksi && <div className="ml-auto flex items-center gap-1">{aksi}</div>}
    </div>
  );
}

/** Baris label di kiri, isian di kanan, untuk kolom ringkasan yang rapat. */
function BarisIsian({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="grid grid-cols-[minmax(0,1fr)_184px] items-center gap-3">
        <label htmlFor={id} className="text-body text-muted-foreground">
          {label}
        </label>
        {children}
      </div>
      {error && (
        <p id={`${id}-error`} className="text-right text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function Stepper({
  label,
  value,
  invalid,
  onChange,
}: {
  label: string;
  value: string;
  invalid?: boolean;
  onChange: (v: string) => void;
}) {
  const n = Number(value) || 0;
  const geser = (d: number) => onChange(String(Math.min(999, Math.max(1, n + d))));
  return (
    <div
      className={cn(
        "flex h-9 items-center rounded-field border border-field-line bg-field has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-solid has-[input:focus-visible]:-outline-offset-1 has-[input:focus-visible]:outline-focus-ring",
        invalid && "border-danger has-[input:focus-visible]:outline-danger",
      )}
    >
      <button
        type="button"
        aria-label={`Kurangi ${label.toLowerCase()}`}
        className="flex size-8 shrink-0 items-center justify-center rounded-l-field text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground disabled:opacity-40"
        disabled={n <= 1}
        onClick={() => geser(-1)}
      >
        <Minus aria-hidden className="size-3.5" />
      </button>
      <input
        aria-label={label}
        aria-invalid={invalid}
        inputMode="numeric"
        maxLength={3}
        className="h-full w-full min-w-0 bg-transparent text-center text-table tabular outline-none"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        aria-label={`Tambah ${label.toLowerCase()}`}
        className="flex size-8 shrink-0 items-center justify-center rounded-r-field text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground disabled:opacity-40"
        disabled={n >= 999}
        onClick={() => geser(1)}
      >
        <Plus aria-hidden className="size-3.5" />
      </button>
    </div>
  );
}

const kartu = "flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4";

function EditorTagihan({
  form: f,
  setForm,
  err,
  tindakan,
  master,
  kunjungan,
  zona,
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
  kunjungan: InfoKunjungan;
  zona: ZonaPraktik;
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
  const uangDiisi = f.uangDiterima.trim() !== "";
  // Non-tunai tidak punya kembalian; server juga menolak nominal di atas total.
  const lebihNonTunai = !tunai && f.metode !== null && (angka(f.uangDiterima) ?? 0) > h.total;
  const galatUang =
    err.uangDiterima ??
    (lebihNonTunai ? `Non-tunai tidak memiliki kembalian, maksimal ${formatRupiah(h.total)}` : undefined);

  const pilihMetode = (m: MetodeBayar) => {
    const uang = angka(f.uangDiterima);
    ubah({
      metode: m,
      uangDiterima: m !== "TUNAI" && (uang === null || uang > h.total) ? formatAngka(h.total) : f.uangDiterima,
    });
  };

  const tambahBiaya = () =>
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
    );

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSimpan();
      }}
      className="flex min-h-0 flex-col"
      data-editor-tagihan
    >
      <DialogHeader className="flex-row items-center gap-4">
        <div className="flex items-center gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-primary-fill text-primary-on">
            <Wallet aria-hidden className="size-6" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <DialogTitle className="text-section">{baru ? "Buat tagihan" : "Ubah tagihan"}</DialogTitle>
            <DialogDescription>Rincian biaya kunjungan dan pencatatan pembayaran</DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <DialogBody className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <dl
          className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[16px] border border-border bg-surface px-4 py-3 text-body lg:col-span-2"
          data-info-kunjungan
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-muted-foreground">
              <UserRound aria-hidden className="size-4" />
            </span>
            <dt className="sr-only">Pasien</dt>
            <dd className="truncate font-semibold">{kunjungan.nama}</dd>
          </div>
          <span aria-hidden className="hidden h-5 w-px bg-border sm:block" />
          <div className="flex gap-2">
            <dt className="text-muted-foreground">No. RM</dt>
            <dd className="font-mono">{kunjungan.nomorRm}</dd>
          </div>
          <span aria-hidden className="hidden h-5 w-px bg-border sm:block" />
          <div className="flex gap-2">
            <dt className="text-muted-foreground">Kunjungan</dt>
            <dd>
              Ke-{kunjungan.nomorKunjungan} · {formatTanggal(new Date(kunjungan.waktuKunjungan), zona, "pendek")}
            </dd>
          </div>
        </dl>
        <div className="flex min-w-0 flex-col gap-4">
          <section aria-labelledby="judul-rincian" className={kartu}>
            <JudulBagian
              id="judul-rincian"
              ikon={ReceiptText}
              aksi={
                <>
                  {perluSegar && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => ubah({ item: [...segar, ...tambahan] })}
                    >
                      <RefreshCw /> Samakan dengan tindakan
                    </Button>
                  )}
                  <span className="text-caption text-muted-foreground tabular">{f.item.length} item</span>
                </>
              }
            >
              Rincian tagihan
            </JudulBagian>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] table-fixed text-table">
                <colgroup>
                  <col />
                  <col className="w-[104px]" />
                  <col className="w-28" />
                  <col className="w-28" />
                  <col className="w-9" />
                </colgroup>
                <thead>
                  <tr className="text-left text-caption text-muted-foreground">
                    <th className="rounded-l-[10px] bg-surface-subtle px-3 py-2 font-medium">Tindakan / biaya</th>
                    <th className="bg-surface-subtle px-2 py-2 text-center font-medium">Jumlah</th>
                    <th className="bg-surface-subtle px-2 py-2 text-right font-medium">Tarif (Rp)</th>
                    <th className="bg-surface-subtle px-2 py-2 text-right font-medium">Subtotal</th>
                    <th className="rounded-r-[10px] bg-surface-subtle" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {f.item.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-4 text-muted-foreground">
                        Belum ada rincian. Tambahkan tindakan pada pemeriksaan atau biaya di bawah.
                      </td>
                    </tr>
                  )}
                  {daftarTindakan.map((i) => {
                    const tarif = angka(i.tarif);
                    return (
                      <tr key={i.kunci} className="align-middle" data-baris-tagihan="TINDAKAN">
                        <td className="px-3 py-2.5">
                          <p className="font-medium">{i.nama}</p>
                          <p className="text-caption text-muted-foreground">
                            {i.tarifMaster === null
                              ? "Tindakan · tarif master belum diisi"
                              : tarif !== null && tarif !== i.tarifMaster
                                ? `Tindakan · master ${formatRupiah(i.tarifMaster)}`
                                : "Tindakan · tarif master"}
                          </p>
                        </td>
                        <td className="px-2 py-2.5 text-center tabular">{i.jumlah}</td>
                        <td className="px-2 py-2">
                          <InputRupiah
                            id={`tarif-${i.kunci}`}
                            label={`Tarif ${i.nama}`}
                            value={i.tarif}
                            error={galat(i.kunci, "tarif")}
                            onChange={(v) => ubahItem(i.kunci, { tarif: v })}
                          />
                        </td>
                        <td className="px-2 py-2.5 text-right tabular">
                          {formatRupiah((angka(i.jumlah) ?? 0) * (tarif ?? 0))}
                        </td>
                        <td />
                      </tr>
                    );
                  })}
                  {tambahan.map((i) => (
                    <tr key={i.kunci} className="align-middle" data-baris-tagihan={i.jenis}>
                      <td className="px-3 py-2">
                        <div className="flex gap-2">
                          <Select
                            aria-label="Jenis biaya"
                            className="h-9 w-24 shrink-0 text-table"
                            value={i.jenis}
                            onValueChange={(v) => ubahItem(i.kunci, { jenis: v as JenisItem })}
                            options={JENIS_TAMBAHAN.map((j) => ({ value: j, label: LABEL_JENIS_ITEM[j] }))}
                          />
                          <Input
                            aria-label="Nama biaya"
                            aria-invalid={!!galat(i.kunci, "nama")}
                            placeholder="Nama biaya"
                            className="h-9 text-table"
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
                        <Stepper
                          label={`Jumlah ${i.nama || "biaya"}`}
                          value={i.jumlah}
                          invalid={!!galat(i.kunci, "jumlah")}
                          onChange={(v) => ubahItem(i.kunci, { jumlah: v })}
                        />
                        {galat(i.kunci, "jumlah") && (
                          <p className="mt-1 text-center text-caption text-danger">{galat(i.kunci, "jumlah")}</p>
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
                      <td className="px-2 py-2.5 text-right tabular">
                        {formatRupiah((angka(i.jumlah) ?? 0) * (angka(i.tarif) ?? 0))}
                      </td>
                      <td className="py-2 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Hapus ${i.nama || "biaya tambahan"}`}
                          onClick={() =>
                            setForm((v) => (v ? { ...v, item: v.item.filter((x) => x.kunci !== i.kunci) } : v))
                          }
                        >
                          <Trash2 />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <Button type="button" variant="outline" size="sm" onClick={tambahBiaya}>
                <Plus /> Tambah biaya
              </Button>
            </div>
            {err.item && <p className="text-table text-danger">{err.item}</p>}
          </section>

          <section aria-labelledby="judul-potongan" className={kartu}>
            <JudulBagian
              id="judul-potongan"
              ikon={Percent}
              aksi={
                f.potonganAktif ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => ubah({ potonganAktif: false, potonganNilai: "", potonganAlasan: "" })}
                  >
                    <X /> Hapus pengurangan
                  </Button>
                ) : (
                  <Button type="button" variant="ghost" size="sm" onClick={() => ubah({ potonganAktif: true })}>
                    <Plus /> Tambah pengurangan
                  </Button>
                )
              }
            >
              Pengurangan biaya
            </JudulBagian>
            {f.potonganAktif && (
              <div className="grid gap-3 sm:grid-cols-[160px_140px_minmax(0,1fr)] sm:items-start">
                <Select
                  aria-label="Jenis pengurangan"
                  value={f.potonganJenis}
                  onValueChange={(v) => ubah({ potonganJenis: v as "NOMINAL" | "PERSEN", potonganNilai: "" })}
                  options={[
                    { value: "NOMINAL", label: "Nominal (Rp)" },
                    { value: "PERSEN", label: "Persen (%)" },
                  ]}
                />
                <div>
                  <div className="relative">
                    <Input
                      aria-label={f.potonganJenis === "PERSEN" ? "Persentase pengurangan" : "Nominal pengurangan"}
                      aria-invalid={!!err["potongan.nilai"]}
                      inputMode="numeric"
                      className="pr-9 text-right tabular"
                      maxLength={f.potonganJenis === "PERSEN" ? 3 : 20}
                      value={f.potonganNilai}
                      onChange={(e) => ubah({ potonganNilai: e.target.value })}
                      onBlur={() => {
                        const n = angka(f.potonganNilai);
                        if (n !== null && f.potonganJenis === "NOMINAL") ubah({ potonganNilai: formatAngka(n) });
                      }}
                    />
                    <span
                      aria-hidden
                      className="pointer-events-none absolute top-1/2 right-3.5 z-10 -translate-y-1/2 text-body text-muted-foreground"
                    >
                      {f.potonganJenis === "PERSEN" ? "%" : "Rp"}
                    </span>
                  </div>
                  {err["potongan.nilai"] && <p className="mt-1 text-caption text-danger">{err["potongan.nilai"]}</p>}
                </div>
                <p className="flex h-11 items-center justify-end text-panel font-semibold tabular">
                  −{formatRupiah(h.potongan)}
                </p>
                <div className="sm:col-span-3">
                  <Input
                    aria-label="Alasan pengurangan"
                    aria-invalid={!!err["potongan.alasan"]}
                    placeholder="Alasan pengurangan, misalnya keluarga staf"
                    maxLength={200}
                    value={f.potonganAlasan}
                    onChange={(e) => ubah({ potonganAlasan: e.target.value })}
                  />
                  {err["potongan.alasan"] && <p className="mt-1 text-caption text-danger">{err["potongan.alasan"]}</p>}
                </div>
              </div>
            )}
          </section>

          <section aria-labelledby="judul-catatan" className={kartu}>
            <JudulBagian id="judul-catatan" ikon={StickyNote}>
              Catatan <span className="font-normal text-muted-foreground">(opsional)</span>
            </JudulBagian>
            <Textarea
              id="catatan-bayar"
              aria-labelledby="judul-catatan"
              aria-invalid={!!err.catatan}
              rows={2}
              maxLength={500}
              placeholder="Catatan pembayaran"
              value={f.catatan}
              onChange={(e) => ubah({ catatan: e.target.value })}
            />
            {err.catatan && <p className="text-caption text-danger">{err.catatan}</p>}
            {perluAlasan && (
              <Field id="alasan-bayar" label="Alasan perubahan" error={err.alasan}>
                {(a) => (
                  <Textarea
                    {...a}
                    rows={2}
                    maxLength={500}
                    placeholder="Wajib diisi karena pemeriksaan sudah final"
                    value={alasan}
                    onChange={(e) => setAlasan(e.target.value)}
                  />
                )}
              </Field>
            )}
          </section>
        </div>

        <aside aria-labelledby="judul-ringkasan" className={cn(kartu, "gap-4 lg:sticky lg:top-0")}>
          <JudulBagian id="judul-ringkasan" ikon={Wallet}>
            Ringkasan pembayaran
          </JudulBagian>
          <dl className="flex flex-col gap-2 text-body">
            <Baris label="Subtotal" nilai={formatRupiah(h.subtotal)} redup data-subtotal />
            <Baris
              label={`Pengurangan${f.potonganAktif && f.potonganJenis === "PERSEN" ? ` (${angka(f.potonganNilai) ?? 0}%)` : ""}`}
              nilai={h.potongan > 0 ? `−${formatRupiah(h.potongan)}` : formatRupiah(0)}
              redup
            />
            <div
              className="mt-1 flex items-baseline justify-between gap-3 border-t border-dashed border-control-border pt-3"
              data-total
            >
              <dt className="font-medium text-foreground">Total tagihan</dt>
              <dd className="text-section font-semibold text-foreground tabular">{formatRupiah(h.total)}</dd>
            </div>
          </dl>

          <div className="flex flex-col gap-3">
            <BarisIsian id="metode-bayar" label="Metode" error={err.metode}>
              <Select
                id="metode-bayar"
                aria-label="Metode pembayaran"
                value={f.metode ?? undefined}
                placeholder="Pilih metode"
                onValueChange={(v) => pilihMetode(v as MetodeBayar)}
                options={METODE_BAYAR.map((m) => ({ value: m, label: LABEL_METODE_PENDEK[m] }))}
              />
            </BarisIsian>
            {f.metode === "LAINNYA" && (
              <BarisIsian id="metode-keterangan" label="Keterangan" error={err.metodeKeterangan}>
                <Input
                  id="metode-keterangan"
                  aria-invalid={!!err.metodeKeterangan}
                  placeholder="Dompet digital"
                  maxLength={100}
                  value={f.metodeKeterangan}
                  onChange={(e) => ubah({ metodeKeterangan: e.target.value })}
                />
              </BarisIsian>
            )}
            <BarisIsian id="uang-diterima" label={tunai ? "Uang diterima" : "Nominal dibayar"} error={galatUang}>
              <div className="relative">
                <span
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3.5 z-10 -translate-y-1/2 text-body text-muted-foreground"
                >
                  Rp
                </span>
                <Input
                  id="uang-diterima"
                  aria-invalid={!!galatUang}
                  inputMode="numeric"
                  className="pl-10 text-right tabular"
                  maxLength={20}
                  value={f.uangDiterima}
                  onChange={(e) => ubah({ uangDiterima: e.target.value })}
                  onBlur={() => {
                    const n = angka(f.uangDiterima);
                    if (n !== null) ubah({ uangDiterima: formatAngka(n) });
                  }}
                />
              </div>
            </BarisIsian>
            <div className="-mt-1 flex justify-end">
              <button
                type="button"
                className="text-caption font-medium text-primary-text underline-offset-4 hover:underline"
                onClick={() => ubah({ uangDiterima: formatAngka(h.total) })}
              >
                {tunai ? "Isi uang pas" : "Isi sesuai total"}
              </button>
            </div>
          </div>

          <dl className="flex flex-col gap-2 text-body" aria-live="polite">
            {h.kembalian > 0 && !lebihNonTunai && (
              <div className="flex items-baseline justify-between gap-3" data-kembalian>
                <dt className="font-medium">Kembalian</dt>
                <dd className="text-panel font-medium tabular">{formatRupiah(h.kembalian)}</dd>
              </div>
            )}
            {h.sisa > 0 && uangDiisi && (
              <div className="flex items-baseline justify-between gap-3" data-sisa>
                <dt className="font-medium">Sisa pembayaran</dt>
                <dd className="text-panel font-medium text-warning tabular">{formatRupiah(h.sisa)}</dd>
              </div>
            )}
          </dl>

          <div className="flex flex-col gap-3 border-t border-border pt-4">
            <BarisIsian id="tanggal-bayar" label="Tanggal bayar" error={err.tanggalBayar}>
              <DateInput id="tanggal-bayar" value={f.tanggalBayar} onValueChange={(v) => ubah({ tanggalBayar: v })} />
            </BarisIsian>
            <div className="grid grid-cols-[minmax(0,1fr)_184px] items-center gap-3">
              <span className="text-body text-muted-foreground">Status</span>
              <span className="flex justify-end">
                <Badge tone={lebihNonTunai ? "danger" : NADA_STATUS[h.status]} titik>
                  {!uangDiisi ? "Belum diisi" : lebihNonTunai ? "Melebihi total" : LABEL_STATUS_BAYAR[h.status]}
                </Badge>
              </span>
            </div>
          </div>
          {perluAlasan && (
            <p className="text-caption text-muted-foreground">
              Pemeriksaan sudah final. Perubahan dicatat bersama alasannya dan tidak mengubah isi rekam medis.
            </p>
          )}
        </aside>
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBatal} disabled={sibuk}>
          Batal
        </Button>
        <Button type="submit" variant="primary" loading={sibuk}>
          <Save /> {baru ? "Simpan pembayaran" : "Simpan perubahan"}
        </Button>
      </DialogFooter>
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
        className="h-9 px-2.5 text-right text-table tabular"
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
      toast.error(
        `Struk belum tercetak${r.alasan ? `: ${r.alasan}` : ""}. Cetak ulang dari tombol Lihat & cetak struk.`,
      );
    }
  } catch {
    toast.error("Struk belum tercetak. Cetak ulang dari tombol Lihat & cetak struk.");
  }
}
