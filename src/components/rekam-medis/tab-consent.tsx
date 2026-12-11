"use client";

import {
  Check,
  ChevronRight,
  FileCheck2,
  FileSignature,
  Fingerprint,
  MessageSquareText,
  MonitorSmartphone,
  PenLine,
  Pencil,
  Plus,
  Save,
  Stethoscope,
  Trash2,
  ShieldCheck,
  TriangleAlert,
  Undo2,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  aksiBuatConsent,
  aksiBuatPenarikan,
  aksiCatatKeputusan,
  aksiHapusConsent,
  aksiMulaiLayarPasien,
  aksiSimpanConsent,
  type HasilConsent,
} from "@/app/(app)/rekam-medis/consent-actions";
import { IsiPenjelasan } from "@/components/consent/isi-consent";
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
import { Input } from "@/components/ui/input";
import { RadioCards } from "@/components/ui/radio-group";
import { wadah } from "@/components/ui/pilihan";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  keputusanDiizinkan,
  kunciNamaTindakan,
  LABEL_JALUR,
  LABEL_KEPUTUSAN,
  LABEL_METODE,
  HUBUNGAN_WALI,
  labelHubungan,
  labelTindakan,
  susunRantai,
  tautanSesuai,
  type IsiConsent,
  type KeputusanConsent,
  type MetodeBukti,
  type StatusTemplateConsent,
} from "@/lib/consent";
import { DateInput } from "@/components/ui/date-input";
import { cn } from "@/lib/cn";
import { formatJam, formatTanggal, type ZonaPraktik } from "@/lib/time";
import type { DataConsent } from "@/server/consent/service";

type Props = {
  pemeriksaanId: string;
  awal: DataConsent[];
  statusPemeriksaan: string;
  /** Pemeriksaan final dengan koreksi terbuka: consent baru tetap bisa dibuat untuk tindakan tambahan. */
  koreksi?: boolean;
  namaPasien: string;
  zona: ZonaPraktik;
  onKotor: (kotor: boolean) => void;
  /** Tindakan kunjungan dari tab Tindakan (isi workspace terkini), untuk ditautkan ke consent. */
  tindakanKunjungan?: TindakanKunjungan[];
  /** Simpan isi workspace lebih dulu agar tindakan yang baru ditambahkan sudah ada di server. */
  simpanTindakan?: () => Promise<boolean>;
  /** Daftar consent terbaru dari server, disimpan workspace agar tidak kembali ke data awal saat berpindah tab. */
  onDaftar?: (daftar: DataConsent[]) => void;
  /** Diagnosis dari tab Anamnesis, untuk mengisi otomatis butir diagnosis consent baru. */
  diagnosisKunjungan?: string;
  /** Status pengesahan isi formulir consent oleh klinik (Pengaturan › Formulir consent). */
  template?: StatusTemplateConsent;
};

export type TindakanKunjungan = {
  kunci: string;
  nama: string;
  gigiFdi: number | null;
  jumlah: number;
  memerlukanConsent: boolean | null;
};

const NADA: Record<KeputusanConsent, "success" | "danger" | "warning" | "neutral"> = {
  SETUJU: "success",
  MENOLAK: "danger",
  DITARIK: "warning",
  TIDAK_DIPERLUKAN: "neutral",
};

type Form = {
  /** Kunci tindakan kunjungan yang dicakup. */
  tautan: string[];
  /** Tindakan ketik bebas, tidak dihitung sebagai persetujuan tindakan kunjungan. */
  tindakan: string[];
  indikasi: string;
  manfaat: string;
  risiko: string;
  alternatif: string;
  diagnosis: string;
  tataCara: string;
  risikoTidakDilakukan: string;
  prognosis: string;
  perkiraanBiaya: string;
  pemberiTglLahir: string | null;
  saksiNama: string;
  /** Pilihan hubungan di form: DIRI, salah satu HUBUNGAN_WALI, atau LAINNYA (diketik di hubunganLain). */
  hubungan: string;
  hubunganLain: string;
  pemberiNama: string;
  metodeBukti: MetodeBukti | "";
  buktiKeterangan: string;
};

function hubunganForm(isi: IsiConsent): Pick<Form, "hubungan" | "hubunganLain"> {
  if (isi.pemberiHubungan === "PASIEN") return { hubungan: "DIRI", hubunganLain: "" };
  if (isi.pemberiHubungan !== "WALI") return { hubungan: "", hubunganLain: "" };
  const k = isi.waliKeterangan ?? "";
  const baku = HUBUNGAN_WALI.find((h) => h.toLowerCase() === k.trim().toLowerCase());
  return baku ? { hubungan: baku, hubunganLain: "" } : { hubungan: "LAINNYA", hubunganLain: k };
}

function keForm(isi: IsiConsent): Form {
  return {
    tautan: isi.tautan.map((t) => t.kunci),
    tindakan: isi.tindakanLepas,
    indikasi: isi.indikasi ?? "",
    manfaat: isi.manfaat ?? "",
    risiko: isi.risiko ?? "",
    alternatif: isi.alternatif ?? "",
    diagnosis: isi.diagnosis ?? "",
    tataCara: isi.tataCara ?? "",
    risikoTidakDilakukan: isi.risikoTidakDilakukan ?? "",
    prognosis: isi.prognosis ?? "",
    perkiraanBiaya: isi.perkiraanBiaya ?? "",
    pemberiTglLahir: isi.pemberiTglLahir,
    saksiNama: isi.saksiNama ?? "",
    ...hubunganForm(isi),
    pemberiNama: isi.pemberiNama ?? "",
    metodeBukti: isi.metodeBukti ?? "",
    buktiKeterangan: isi.buktiKeterangan ?? "",
  };
}

function keInput(f: Form) {
  const { hubungan, hubunganLain, ...sisa } = f;
  return {
    ...sisa,
    pemberiTglLahir: f.pemberiTglLahir ?? "",
    pemberiHubungan: hubungan === "" ? null : hubungan === "DIRI" ? ("PASIEN" as const) : ("WALI" as const),
    waliKeterangan: hubungan === "LAINNYA" ? hubunganLain : hubungan === "DIRI" ? "" : hubungan,
    metodeBukti: f.metodeBukti || null,
  };
}

function waktu(iso: string, zona: ZonaPraktik) {
  const d = new Date(iso);
  return `${formatTanggal(d, zona, "panjang")} ${formatJam(d, zona)}`;
}

export function TabConsent({
  pemeriksaanId,
  awal,
  statusPemeriksaan,
  koreksi = false,
  namaPasien,
  zona,
  onKotor,
  tindakanKunjungan = [],
  simpanTindakan,
  onDaftar,
  diagnosisKunjungan = "",
  template = { status: "BELUM" },
}: Props) {
  const [daftar, setDaftar] = React.useState(awal);
  const [sibuk, mulai] = React.useTransition();
  const rantai = susunRantai(daftar);
  const bisaBaru = statusPemeriksaan === "DRAF" || (statusPemeriksaan === "FINAL" && koreksi);
  const [bukaId, setBukaId] = React.useState<string | null>(null);
  const drafBuka = daftar.find((c) => c.id === bukaId && !c.keputusan) ?? null;

  const jalankan = (fn: () => Promise<HasilConsent>, sukses?: string) =>
    new Promise<HasilConsent>((selesai) => {
      mulai(async () => {
        const r = await fn();
        if (r.ok && r.daftar) {
          setDaftar(r.daftar);
          onDaftar?.(r.daftar);
          if (sukses) toast.success(sukses);
        } else if (!r.fieldErrors) toast.error(r.error ?? "Consent gagal disimpan");
        selesai(r);
      });
    });

  const buatLaluBuka = async (fn: () => Promise<HasilConsent>) => {
    const lama = new Set(daftar.map((c) => c.id));
    const r = await jalankan(fn);
    const baru = r.ok ? r.daftar?.find((c) => !lama.has(c.id)) : undefined;
    if (baru) setBukaId(baru.id);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-panel border border-border bg-surface px-4 py-3">
        {bisaBaru && (
          <Button
            type="button"
            variant="primary"
            loading={sibuk}
            onClick={() => void buatLaluBuka(() => aksiBuatConsent(pemeriksaanId))}
          >
            <Plus /> Consent baru
          </Button>
        )}
        <p
          role="note"
          className="flex min-w-0 flex-1 items-center gap-2 text-body"
          data-status-template={template.status}
        >
          {template.status === "SAH" ? (
            <ShieldCheck aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          ) : (
            <TriangleAlert aria-hidden className="size-4 shrink-0 text-warning" />
          )}
          <span>
            <span className="font-semibold">
              {template.status === "SAH"
                ? `Isi formulir disahkan ${template.oleh}`
                : template.status === "BERUBAH"
                  ? "Isi formulir persetujuan berubah sejak disahkan"
                  : "Isi formulir persetujuan belum disahkan klinik"}
            </span>
            <span className="text-muted-foreground">
              {" "}
              — tanda tangan di layar adalah bukti persetujuan, bukan tanda tangan elektronik bersertifikat.
            </span>
            {template.status !== "SAH" && (
              <>
                {" "}
                <Link href="/pengaturan?bagian=consent" className="font-medium text-primary-text hover:underline">
                  {template.status === "BERUBAH" ? "Sahkan ulang" : "Sahkan di Pengaturan"}
                </Link>
              </>
            )}
          </span>
        </p>
      </div>

      {rantai.length === 0 ? (
        <div className="rounded-panel border border-border bg-surface">
          <EmptyState
            icon={FileSignature}
            title="Belum ada consent"
            description={
              bisaBaru
                ? "Buat consent untuk tindakan yang memerlukan persetujuan pasien atau wali."
                : "Kunjungan ini tidak memiliki catatan consent."
            }
          />
        </div>
      ) : (
        rantai.map((r) => (
          <KartuConsent
            key={r.akar.id}
            urutan={r.urutan}
            efektif={r.efektif}
            pemeriksaanId={pemeriksaanId}
            statusPemeriksaan={statusPemeriksaan}
            drafTerbuka={bisaBaru}
            namaPasien={namaPasien}
            zona={zona}
            sibuk={sibuk}
            onBuka={setBukaId}
            onTarik={(id) => void buatLaluBuka(() => aksiBuatPenarikan(pemeriksaanId, id))}
            tindakanKunjungan={bisaBaru ? tindakanKunjungan : null}
          />
        ))
      )}

      {drafBuka && (
        <FormConsent
          key={drafBuka.id}
          c={drafBuka}
          pemeriksaanId={pemeriksaanId}
          namaPasien={namaPasien}
          sibuk={sibuk}
          jalankan={jalankan}
          onKotor={onKotor}
          tindakanKunjungan={tindakanKunjungan}
          simpanTindakan={simpanTindakan}
          diagnosisKunjungan={diagnosisKunjungan}
          onTutup={() => setBukaId(null)}
        />
      )}
    </div>
  );
}

function KartuConsent({
  urutan,
  efektif,
  statusPemeriksaan,
  drafTerbuka,
  zona,
  sibuk,
  onBuka,
  onTarik,
  tindakanKunjungan,
}: {
  urutan: DataConsent[];
  efektif: DataConsent | null;
  pemeriksaanId: string;
  statusPemeriksaan: string;
  /** Draf consent baru masih bisa diisi: pemeriksaan draf atau koreksi terbuka. */
  drafTerbuka: boolean;
  namaPasien: string;
  zona: ZonaPraktik;
  sibuk: boolean;
  onBuka: (id: string) => void;
  onTarik: (id: string) => void;
  /** Diisi selama consent masih dapat dibuat (draf atau koreksi) untuk menandai tautan yang tidak berlaku. */
  tindakanKunjungan: TindakanKunjungan[] | null;
}) {
  const terakhir = urutan[urutan.length - 1];
  const draf = terakhir.keputusan ? null : terakhir;
  // Penarikan boleh dilanjutkan setelah final; draf consent biasa hanya selama draf atau koreksi.
  const bisaLanjut = !!draf && statusPemeriksaan !== "BATAL" && (!!draf.consentSebelumnyaId || drafTerbuka);
  const judul = (efektif ?? terakhir).isi.tindakan.join(", ") || "Consent baru";
  const bisaTarik =
    !draf && efektif?.keputusan === "SETUJU" && efektif.id === terakhir.id && statusPemeriksaan !== "BATAL";
  // B-01: persetujuan hanya berlaku untuk tindakan yang tertaut dan belum berubah sejak disetujui.
  const peta = new Map((tindakanKunjungan ?? []).map((t) => [t.kunci, t]));
  const berubah =
    tindakanKunjungan && efektif?.keputusan === "SETUJU"
      ? efektif.isi.tautan.filter((t) => {
          const x = peta.get(t.kunci);
          return !x || !tautanSesuai(t, x);
        })
      : [];
  const tanpaTautan =
    !!tindakanKunjungan &&
    efektif?.keputusan === "SETUJU" &&
    efektif.isi.tautan.length === 0 &&
    efektif.isi.tindakanLepas.length > 0;

  return (
    <section
      aria-label={`Consent: ${judul}`}
      data-consent={urutan[0].id}
      className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-panel font-semibold">{judul}</h3>
        {efektif?.keputusan ? (
          <Badge tone={NADA[efektif.keputusan]}>{LABEL_KEPUTUSAN[efektif.keputusan]}</Badge>
        ) : (
          <Badge tone="neutral">Draf, belum ada keputusan</Badge>
        )}
        {bisaTarik && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-auto"
            disabled={sibuk}
            onClick={() => onTarik(efektif.id)}
          >
            <Undo2 /> Catat penarikan
          </Button>
        )}
      </div>

      {berubah.length > 0 && (
        <div data-tautan-berubah={berubah.length}>
          <Alert tone="warning" title="Tindakan berubah setelah persetujuan">
            {berubah.map(labelTindakan).join(", ")} sudah diubah atau dihapus di tab Tindakan, sehingga persetujuan ini
            tidak lagi berlaku untuknya. Buat consent baru untuk tindakan yang sekarang.
          </Alert>
        </div>
      )}
      {tanpaTautan && (
        <div data-tanpa-tautan="">
          <Alert tone="info" title="Consent lama belum tertaut ke tindakan">
            Consent ini dicatat sebelum tindakan ditautkan lewat daftar dan tautannya tidak dapat dipastikan, jadi tidak
            dihitung saat pengesahan. Isinya tetap tersimpan utuh. Buat consent baru bila tindakan ini masih memerlukan
            persetujuan.
          </Alert>
        </div>
      )}

      {urutan.some((c) => c.keputusan) && (
        <ol aria-label="Riwayat keputusan" className="flex flex-col divide-y divide-border border-t border-border pt-5">
          {urutan
            .filter((c) => c.keputusan)
            .map((c) => (
              <ItemKeputusan key={c.id} c={c} zona={zona} />
            ))}
        </ol>
      )}

      {draf && (
        <div className={cn("flex flex-wrap items-center gap-3 rounded-field px-4 py-3", wadah)}>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-selected text-primary-text">
            <FileSignature aria-hidden className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-body font-medium">
              {draf.consentSebelumnyaId
                ? "Draf penarikan persetujuan"
                : bisaLanjut
                  ? "Draf consent belum lengkap"
                  : "Draf tidak dilanjutkan"}
            </p>
            <p className="text-caption text-muted-foreground" data-draf-tertinggal={bisaLanjut ? undefined : ""}>
              {bisaLanjut
                ? draf.isi.tindakan.length
                  ? draf.isi.tindakan.join(", ")
                  : "Belum ada tindakan terkait"
                : statusPemeriksaan === "BATAL"
                  ? "Pemeriksaan dibatalkan sebelum consent ini diputuskan"
                  : "Belum diputuskan saat pemeriksaan disahkan. Buat koreksi bila consent ini masih perlu dicatat."}
            </p>
          </div>
          {bisaLanjut && (
            <Button type="button" variant="primary" size="sm" disabled={sibuk} onClick={() => onBuka(draf.id)}>
              <Pencil /> Lanjutkan pengisian
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

function BagianConsent({
  no,
  judul,
  deskripsi,
  selesai,
  children,
}: {
  no: number;
  judul: string;
  deskripsi: string;
  selesai: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)] xl:gap-8">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full text-table font-semibold transition-colors duration-300",
            selesai ? "bg-primary-fill text-primary-on" : "border border-field-line bg-field text-primary-text",
          )}
        >
          {selesai ? <Check className="size-4" /> : no}
        </span>
        <div className="flex flex-col gap-0.5">
          <h4 className="text-body font-semibold">{judul}</h4>
          <p className="text-caption text-muted-foreground">{deskripsi}</p>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </section>
  );
}

function Info({
  ikon: Ikon,
  label,
  lebar,
  children,
}: {
  ikon: LucideIcon;
  label: string;
  lebar?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("grid grid-cols-[16px_minmax(0,1fr)] content-start gap-x-2.5", lebar && "sm:col-span-full")}>
      <Ikon aria-hidden className="mt-0.5 size-4 text-muted-foreground" strokeWidth={1.6} />
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="col-start-2 text-body break-words">{children}</dd>
    </div>
  );
}

function SidikIsi({ hash }: { hash: string }) {
  return (
    <span
      className="ml-auto flex items-center gap-1.5 text-caption text-muted-foreground"
      title={`Kode keaslian lengkap: ${hash}. Kode berubah bila isi persetujuan diubah.`}
    >
      <Fingerprint aria-hidden className="size-3.5" strokeWidth={1.6} />
      Kode keaslian <span className="font-mono tabular">{hash.slice(0, 16)}</span>
    </span>
  );
}

function ItemKeputusan({ c, zona }: { c: DataConsent; zona: ZonaPraktik }) {
  const k = c.keputusan!;
  const adaPemberi = k !== "TIDAK_DIPERLUKAN";
  return (
    <li data-keputusan={k} className="flex flex-col gap-4 py-5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-body font-medium">{LABEL_KEPUTUSAN[k]}</p>
        <p className="text-caption text-muted-foreground tabular">{waktu(c.diputuskanAt!, zona)}</p>
      </div>

      <dl
        className={cn(
          "grid gap-x-8 gap-y-4 sm:grid-cols-2",
          c.adaTandaTangan ? "xl:grid-cols-[repeat(4,minmax(0,1fr))_auto]" : "xl:grid-cols-4",
        )}
      >
        {adaPemberi && (
          <Info ikon={UserRound} label="Pasien/Wali">
            {c.isi.pemberiNama}
            <span className="text-muted-foreground"> · {labelHubungan(c.isi)}</span>
          </Info>
        )}
        {adaPemberi && c.isi.metodeBukti && (
          <Info ikon={FileCheck2} label="Metode bukti">
            {LABEL_METODE[c.isi.metodeBukti]}
            {c.isi.buktiKeterangan && <span className="text-muted-foreground"> · {c.isi.buktiKeterangan}</span>}
          </Info>
        )}
        <Info ikon={MonitorSmartphone} label="Dicatat melalui">
          {LABEL_JALUR[c.dicatatMelalui!]}
        </Info>
        <Info ikon={Stethoscope} label="Dokter penjelas">
          {c.dokterPenjelas?.nama ?? "—"}
        </Info>
        {c.adaTandaTangan && (
          <Info ikon={PenLine} label="Tanda tangan">
            <span className="mt-1 block h-10 w-28 overflow-hidden rounded-[8px] border border-border bg-white">
              <Image
                unoptimized
                src={`/api/consent/${c.id}/ttd`}
                alt={`Tanda tangan ${c.isi.pemberiNama ?? ""}`}
                width={240}
                height={96}
                className="size-full object-contain"
              />
            </span>
          </Info>
        )}
        {c.alasan && (
          <Info ikon={MessageSquareText} label="Alasan" lebar>
            <span className="whitespace-pre-wrap">{c.alasan}</span>
          </Info>
        )}
      </dl>
      {k === "SETUJU" || k === "MENOLAK" ? (
        <details className="group rounded-field border border-border">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 rounded-field px-4 py-3 outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-[-2px] focus-visible:outline-focus-ring group-open:rounded-b-none [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2 text-body font-medium text-primary-text">
              <ChevronRight aria-hidden className="size-4 transition-transform duration-200 group-open:rotate-90" />
              Lihat isi penjelasan
            </span>
            {c.hashIsi && <SidikIsi hash={c.hashIsi} />}
          </summary>
          <div className="border-t border-border p-4">
            <IsiPenjelasan isi={c.isi} />
          </div>
        </details>
      ) : (
        c.hashIsi && (
          <div className="flex justify-end">
            <SidikIsi hash={c.hashIsi} />
          </div>
        )
      )}
    </li>
  );
}

function FormConsent({
  c,
  pemeriksaanId,
  namaPasien,
  sibuk,
  jalankan,
  onKotor,
  tindakanKunjungan,
  simpanTindakan,
  diagnosisKunjungan,
  onTutup,
}: {
  c: DataConsent;
  pemeriksaanId: string;
  namaPasien: string;
  sibuk: boolean;
  jalankan: (fn: () => Promise<HasilConsent>, sukses?: string) => Promise<HasilConsent>;
  onKotor: (kotor: boolean) => void;
  tindakanKunjungan: TindakanKunjungan[];
  simpanTindakan?: () => Promise<boolean>;
  diagnosisKunjungan: string;
  onTutup: () => void;
}) {
  const router = useRouter();
  const penarikan = !!c.consentSebelumnyaId;
  // Butir diagnosis yang masih kosong diisi dari tab Anamnesis; dokter tetap bisa mengubahnya.
  const isiOtomatis = !penarikan && !c.isi.diagnosis && !!diagnosisKunjungan;
  const [form, setForm] = React.useState<Form>(() => ({
    ...keForm(c.isi),
    ...(isiOtomatis ? { diagnosis: diagnosisKunjungan } : {}),
  }));
  const [revisi, setRevisi] = React.useState(c.revisi);
  const [kotor, setKotor] = React.useState(isiOtomatis);
  const [err, setErr] = React.useState<Record<string, string>>({});
  const [tindakanBaru, setTindakanBaru] = React.useState("");
  const [dialog, setDialog] = React.useState(false);
  const [hapus, setHapus] = React.useState(false);

  React.useEffect(() => {
    onKotor(kotor);
    return () => onKotor(false);
  }, [kotor, onKotor]);

  const ubah = (patch: Partial<Form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setKotor(true);
  };

  const peta = new Map(tindakanKunjungan.map((t) => [t.kunci, t]));
  // Tautan yang tindakannya sudah dihapus dari tab Tindakan, dan tautan yang isinya berubah sejak disimpan.
  const hilang = penarikan ? [] : c.isi.tautan.filter((t) => form.tautan.includes(t.kunci) && !peta.has(t.kunci));
  const perluSimpanUlang =
    !penarikan &&
    form.tautan.some((k) => {
      const lama = c.isi.tautan.find((t) => t.kunci === k);
      const kini = peta.get(k);
      return !!lama && !!kini && !tautanSesuai(lama, kini);
    });

  const simpan = async () => {
    if (!penarikan && form.tautan.length && simpanTindakan && !(await simpanTindakan())) {
      setErr({ ...err, tindakan: "Tab Tindakan belum tersimpan. Periksa isiannya lalu coba lagi." });
      return null;
    }
    const r = await jalankan(() => aksiSimpanConsent(pemeriksaanId, c.id, revisi, keInput(form)));
    if (r.ok) {
      const baru = r.daftar?.find((x) => x.id === c.id);
      if (baru) setRevisi(baru.revisi);
      setKotor(false);
      setErr({});
      return baru?.revisi ?? revisi;
    }
    setErr(r.fieldErrors ?? {});
    return null;
  };

  const pilih = (kunci: string, aktif: boolean) =>
    ubah({ tautan: aktif ? [...form.tautan, kunci] : form.tautan.filter((k) => k !== kunci) });

  // B: nama yang diketik dan ternyata ada di daftar tindakan kunjungan diarahkan ke daftar centang, karena hanya
  // tindakan tertaut yang dihitung sebagai persetujuan.
  const cocokDaftar = (nama: string) =>
    tindakanKunjungan.filter((t) => kunciNamaTindakan(t.nama) === kunciNamaTindakan(nama));

  const tambahTindakan = () => {
    const t = tindakanBaru.trim();
    if (!t) return;
    if (form.tindakan.some((x) => kunciNamaTindakan(x) === kunciNamaTindakan(t))) {
      setErr({ ...err, tindakan: "Tindakan sudah ada" });
      return;
    }
    const sama = cocokDaftar(t);
    if (sama.length) {
      setErr({
        ...err,
        tindakan:
          sama.length === 1
            ? `"${labelTindakan(sama[0])}" ada di daftar tindakan kunjungan. Centang di daftar agar tertaut.`
            : `Ada ${sama.length} tindakan "${sama[0].nama}" di daftar kunjungan. Centang yang dimaksud.`,
      });
      return;
    }
    ubah({ tindakan: [...form.tindakan, t] });
    setTindakanBaru("");
    setErr({ ...err, tindakan: "" });
  };

  const perluSimpan = kotor || perluSimpanUlang;

  const tutup = async () => {
    if (perluSimpan && (await simpan()) === null) return;
    onTutup();
  };

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && void tutup()}>
        <DialogContent className="w-[min(1120px,calc(100vw-48px))]" data-dialog-consent>
          <DialogHeader className="flex-row items-center gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-primary-fill text-primary-on">
              <FileSignature aria-hidden className="size-6" />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <DialogTitle className="text-section">
                {penarikan ? "Catat penarikan persetujuan" : "Informed consent"}
              </DialogTitle>
              <DialogDescription>Isian tersimpan sebagai draf saat popup ditutup.</DialogDescription>
            </div>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-6">
            {penarikan ? (
              <Alert tone="info" title="Penarikan persetujuan">
                Isi penjelasan disalin dari persetujuan sebelumnya. Lengkapi data pasien/wali dan metode bukti, lalu
                tampilkan kepada pasien atau catat keputusan.
              </Alert>
            ) : (
              <>
                <BagianConsent
                  no={1}
                  judul="Tindakan terkait"
                  deskripsi="Pilih tindakan kunjungan yang dijelaskan. Satu consent boleh mencakup beberapa tindakan."
                  selesai={form.tautan.length > 0}
                >
                  <fieldset className="flex flex-col gap-2">
                    <legend className="mb-1 text-body font-medium">Dari tab Tindakan</legend>
                    {tindakanKunjungan.length === 0 ? (
                      <p className="rounded-field border border-dashed border-border px-4 py-3 text-body text-muted-foreground">
                        Belum ada tindakan di kunjungan ini. Tambahkan di tab Tindakan, lalu pilih di sini.
                      </p>
                    ) : (
                      <ul
                        className="flex flex-col divide-y divide-border rounded-field border border-border"
                        aria-label="Tindakan kunjungan"
                      >
                        {tindakanKunjungan.map((t) => {
                          const dipilih = form.tautan.includes(t.kunci);
                          return (
                            <li key={t.kunci}>
                              <label
                                className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-surface-hover"
                                data-tindakan-consent={t.kunci}
                              >
                                <input
                                  type="checkbox"
                                  checked={dipilih}
                                  onChange={(e) => pilih(t.kunci, e.target.checked)}
                                  className="size-4 shrink-0 cursor-pointer accent-[var(--primary-fill)]"
                                />
                                <span className="min-w-0 flex-1 text-body">{labelTindakan(t)}</span>
                                {t.memerlukanConsent === true && <Badge tone="warning">Memerlukan consent</Badge>}
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {hilang.length > 0 && (
                      <div data-tautan-hilang="">
                        <Alert tone="warning" title="Tindakan sudah dihapus dari tab Tindakan">
                          {hilang.map(labelTindakan).join(", ")}. Lepaskan dari consent ini sebelum menyimpan.{" "}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              ubah({ tautan: form.tautan.filter((k) => !hilang.some((h) => h.kunci === k)) })
                            }
                          >
                            Lepaskan
                          </Button>
                        </Alert>
                      </div>
                    )}
                    {perluSimpanUlang && (
                      <p className="text-caption text-muted-foreground" data-tautan-diperbarui="">
                        Tindakan yang dipilih berubah di tab Tindakan sejak consent disimpan. Isinya diperbarui saat
                        consent disimpan.
                      </p>
                    )}
                  </fieldset>
                  <Field
                    id={`tindakan-${c.id}`}
                    label="Tindakan lain"
                    optional
                    error={err.tindakan || undefined}
                    hint="Untuk tindakan yang belum ada di tab Tindakan. Tidak dihitung sebagai persetujuan saat pengesahan."
                  >
                    {(a) => (
                      <div className="flex flex-col gap-2">
                        {form.tindakan.length > 0 && (
                          <ul className="flex flex-wrap gap-1.5" aria-label="Daftar tindakan lain">
                            {form.tindakan.map((t) => (
                              <li
                                key={t}
                                className="flex items-center gap-1 rounded-full bg-surface-selected py-1 pr-1 pl-3 text-table"
                              >
                                {t}
                                <button
                                  type="button"
                                  aria-label={`Hapus tindakan ${t}`}
                                  className="grid size-6 place-items-center rounded-full hover:bg-surface-hover"
                                  onClick={() => ubah({ tindakan: form.tindakan.filter((x) => x !== t) })}
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                        <div className="flex gap-2">
                          <Input
                            {...a}
                            value={tindakanBaru}
                            maxLength={200}
                            placeholder="Nama tindakan"
                            onChange={(e) => setTindakanBaru(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                tambahTindakan();
                              }
                            }}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            onClick={tambahTindakan}
                            disabled={!tindakanBaru.trim()}
                          >
                            <Plus /> Tambah
                          </Button>
                        </div>
                      </div>
                    )}
                  </Field>
                </BagianConsent>
                <BagianConsent
                  no={2}
                  judul="Informasi yang dijelaskan"
                  deskripsi="Disampaikan dokter gigi kepada pasien atau wali. Urutan mengikuti formulir persetujuan."
                  selesai={
                    !!(form.indikasi && form.manfaat && form.risiko && form.alternatif && form.risikoTidakDilakukan)
                  }
                >
                  <div className="grid gap-4 md:grid-cols-2">
                    {(
                      [
                        ["diagnosis", "Diagnosis", true, 2, 1000, "Terisi dari tab Anamnesis. Ubah bila perlu."],
                        ["indikasi", "Indikasi", false, 3, 4000, undefined],
                        ["tataCara", "Tata cara", true, 3, 2000, "Misalnya dengan anestesi lokal."],
                        ["manfaat", "Tujuan", false, 3, 4000, undefined],
                        ["risiko", "Risiko dan komplikasi", false, 4, 4000, "Termasuk kemungkinan perluasan tindakan."],
                        ["alternatif", "Alternatif dan risikonya", false, 4, 4000, undefined],
                        ["risikoTidakDilakukan", "Risiko bila tidak dilakukan", false, 3, 4000, undefined],
                        ["prognosis", "Prognosis", true, 3, 1000, undefined],
                      ] as const
                    ).map(([k, label, opsional, baris, maks, hint]) => (
                      <Field
                        key={k}
                        id={`${k}-${c.id}`}
                        label={label}
                        required={!opsional}
                        optional={opsional}
                        hint={hint}
                        error={err[k]}
                      >
                        {(a) => (
                          <Textarea
                            {...a}
                            rows={baris}
                            maxLength={maks}
                            value={form[k]}
                            onChange={(e) => ubah({ [k]: e.target.value })}
                          />
                        )}
                      </Field>
                    ))}
                    <Field
                      id={`biaya-${c.id}`}
                      label="Perkiraan biaya"
                      optional
                      hint="Contoh: Rp 350.000 – 500.000"
                      error={err.perkiraanBiaya}
                    >
                      {(a) => (
                        <Input
                          {...a}
                          value={form.perkiraanBiaya}
                          maxLength={200}
                          onChange={(e) => ubah({ perkiraanBiaya: e.target.value })}
                        />
                      )}
                    </Field>
                  </div>
                </BagianConsent>
              </>
            )}

            <BagianConsent
              no={penarikan ? 1 : 3}
              judul="Pasien/Wali dan bukti"
              deskripsi="Penerima penjelasan yang memberi keputusan, saksi, dan cara bukti direkam."
              selesai={
                !!(
                  form.hubungan &&
                  form.pemberiNama &&
                  form.metodeBukti &&
                  (form.hubungan !== "LAINNYA" || form.hubunganLain.trim())
                )
              }
            >
              <div className="grid gap-4 md:grid-cols-2">
                <Field id={`pemberi-${c.id}`} label="Hubungan dengan pasien" required error={err.pemberiHubungan}>
                  {(a) => (
                    <Select
                      {...a}
                      value={form.hubungan || undefined}
                      placeholder="Pilih hubungan"
                      onValueChange={(v) =>
                        ubah({
                          hubungan: v,
                          pemberiNama: v === "DIRI" && !form.pemberiNama ? namaPasien : form.pemberiNama,
                        })
                      }
                      options={[
                        { value: "DIRI", label: "Diri sendiri" },
                        ...HUBUNGAN_WALI.map((h) => ({ value: h, label: h })),
                        { value: "LAINNYA", label: "Lainnya" },
                      ]}
                    />
                  )}
                </Field>
                {form.hubungan === "LAINNYA" ? (
                  <Field id={`wali-${c.id}`} label="Hubungan lainnya" required error={err.waliKeterangan}>
                    {(a) => (
                      <Input
                        {...a}
                        value={form.hubunganLain}
                        maxLength={200}
                        placeholder="Contoh: anak, saudara kandung"
                        onChange={(e) => ubah({ hubunganLain: e.target.value })}
                      />
                    )}
                  </Field>
                ) : (
                  <div aria-hidden className="max-md:hidden" />
                )}
                <Field id={`nama-pemberi-${c.id}`} label="Nama pasien/wali" required error={err.pemberiNama}>
                  {(a) => (
                    <Input
                      {...a}
                      value={form.pemberiNama}
                      maxLength={200}
                      onChange={(e) => ubah({ pemberiNama: e.target.value })}
                    />
                  )}
                </Field>
                <Field
                  id={`tgl-lahir-pemberi-${c.id}`}
                  label="Tanggal lahir pasien/wali"
                  optional
                  error={err.pemberiTglLahir}
                >
                  {(a) => (
                    <DateInput
                      {...a}
                      value={form.pemberiTglLahir}
                      toYear={new Date().getFullYear()}
                      onValueChange={(v) => ubah({ pemberiTglLahir: v })}
                    />
                  )}
                </Field>
                <Field id={`saksi-${c.id}`} label="Saksi (tenaga kesehatan)" optional error={err.saksiNama}>
                  {(a) => (
                    <Input
                      {...a}
                      value={form.saksiNama}
                      maxLength={200}
                      onChange={(e) => ubah({ saksiNama: e.target.value })}
                    />
                  )}
                </Field>
                <Field
                  id={`metode-${c.id}`}
                  label="Metode bukti"
                  required
                  error={err.metodeBukti}
                  hint="Cara pasien atau wali menyatakan keputusannya"
                >
                  {(a) => (
                    <Select
                      {...a}
                      value={form.metodeBukti || undefined}
                      placeholder="Pilih metode bukti"
                      onValueChange={(v) => ubah({ metodeBukti: v as MetodeBukti })}
                      options={(["TANDA_TANGAN_LAYAR", "FORMULIR_KERTAS", "LAINNYA"] as const).map((v) => ({
                        value: v,
                        label: LABEL_METODE[v],
                      }))}
                    />
                  )}
                </Field>
                {(form.metodeBukti === "FORMULIR_KERTAS" || form.metodeBukti === "LAINNYA") && (
                  <Field
                    id={`bukti-${c.id}`}
                    label={form.metodeBukti === "LAINNYA" ? "Keterangan metode bukti" : "Keterangan formulir"}
                    optional={form.metodeBukti === "FORMULIR_KERTAS"}
                    error={err.buktiKeterangan}
                    hint={
                      form.metodeBukti === "FORMULIR_KERTAS"
                        ? "Misalnya nomor atau lokasi penyimpanan formulir."
                        : undefined
                    }
                  >
                    {(a) => (
                      <Input
                        {...a}
                        value={form.buktiKeterangan}
                        maxLength={500}
                        onChange={(e) => ubah({ buktiKeterangan: e.target.value })}
                      />
                    )}
                  </Field>
                )}
              </div>
            </BagianConsent>
          </DialogBody>

          <DialogFooter className="items-center">
            <Button type="button" variant="ghost" className="mr-auto" disabled={sibuk} onClick={() => setHapus(true)}>
              <Trash2 /> Hapus draf
            </Button>
            <Button
              type="button"
              variant="outline"
              loading={sibuk}
              disabled={!perluSimpan}
              onClick={() => void simpan()}
            >
              <Save /> Simpan draf consent
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={sibuk}
              onClick={async () => {
                const rev = perluSimpan ? await simpan() : revisi;
                if (rev === null) return;
                const r = await aksiMulaiLayarPasien(c.id);
                if (!r.ok) {
                  setErr(r.fieldErrors ?? {});
                  toast.error(r.error ?? "Layar pasien tidak dapat dibuka");
                  return;
                }
                onKotor(false);
                router.replace(`/layar-pasien/${c.id}`);
              }}
            >
              <MonitorSmartphone /> Tampilkan ke pasien
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={sibuk}
              onClick={async () => {
                if (perluSimpan && (await simpan()) === null) return;
                setDialog(true);
              }}
            >
              <FileSignature /> Catat keputusan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DialogKeputusan
        open={dialog}
        onOpenChange={setDialog}
        penarikan={penarikan}
        metode={form.metodeBukti || null}
        sibuk={sibuk}
        onCatat={async (keputusan, alasan) => {
          const r = await jalankan(
            () => aksiCatatKeputusan(pemeriksaanId, c.id, revisi, { keputusan, alasan }),
            "Keputusan consent dicatat",
          );
          if (r.ok) {
            setKotor(false);
            setDialog(false);
            return null;
          }
          setErr(r.fieldErrors ?? {});
          return r.error ?? "Keputusan gagal dicatat";
        }}
      />

      <Dialog open={hapus} onOpenChange={setHapus}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Hapus draf consent?</DialogTitle>
            <DialogDescription>
              Draf yang belum diputuskan akan dihapus. Keputusan yang sudah dicatat tidak terpengaruh.
            </DialogDescription>
          </DialogHeader>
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
              onClick={async () => {
                setKotor(false);
                const r = await jalankan(() => aksiHapusConsent(pemeriksaanId, c.id), "Draf consent dihapus");
                if (r.ok) setHapus(false);
              }}
            >
              Hapus draf
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function DialogKeputusan({
  open,
  onOpenChange,
  penarikan,
  metode,
  sibuk,
  onCatat,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  penarikan: boolean;
  metode: MetodeBukti | null;
  sibuk: boolean;
  onCatat: (keputusan: KeputusanConsent, alasan: string) => Promise<string | null>;
}) {
  const [pilihan, setPilihan] = React.useState<string>("");
  const [alasan, setAlasan] = React.useState("");
  const [galat, setGalat] = React.useState<string | null>(null);
  const layar = metode === "TANDA_TANGAN_LAYAR";
  const opsi = keputusanDiizinkan(penarikan, "WORKSPACE").filter((k) => !layar || k === "TIDAK_DIPERLUKAN");

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setPilihan("");
          setAlasan("");
          setGalat(null);
        }
      }}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Catat keputusan consent</DialogTitle>
          <DialogDescription>
            Keputusan yang sudah dicatat tidak dapat diubah. Perubahan sikap pasien dicatat sebagai penarikan.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          {layar && (
            <Alert tone="info" title="Metode tanda tangan di layar">
              Setuju, menolak, atau penarikan dengan metode ini direkam melalui “Tampilkan ke pasien”.
            </Alert>
          )}
          {opsi.length > 0 && (
            <RadioCards
              label="Keputusan"
              value={pilihan}
              onValueChange={setPilihan}
              options={opsi.map((k) => ({ value: k, label: LABEL_KEPUTUSAN[k] }))}
            />
          )}
          <Field
            id="alasan-keputusan"
            label="Alasan"
            optional={pilihan !== "TIDAK_DIPERLUKAN"}
            hint={pilihan === "TIDAK_DIPERLUKAN" ? "Jelaskan dasar consent tidak diperlukan sesuai SOP." : undefined}
          >
            {(a) => (
              <Textarea {...a} rows={3} maxLength={2000} value={alasan} onChange={(e) => setAlasan(e.target.value)} />
            )}
          </Field>
          {galat && (
            <p role="alert" className="text-body text-danger">
              {galat}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Batal
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant="primary"
            loading={sibuk}
            disabled={!pilihan}
            onClick={async () => setGalat(await onCatat(pilihan as KeputusanConsent, alasan))}
          >
            Catat keputusan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
