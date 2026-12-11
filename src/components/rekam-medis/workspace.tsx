"use client";

import {
  AlertCircle,
  CalendarClock,
  Check,
  ClipboardList,
  FileCheck2,
  FileSignature,
  IdCard,
  Loader2,
  RotateCcw,
  Save,
  Stethoscope,
  Trash2,
  UserRound,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import Link from "next/link";
import * as React from "react";
import { MenuDokumen } from "@/components/dokumen/menu-dokumen";
import { UnsavedGuard } from "@/components/shell/unsaved-guard";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { daftarDokumenPemeriksaan } from "@/lib/menu-dokumen";
import { JENIS_KELAMIN } from "@/lib/schemas/pasien";
import { inisial } from "@/lib/format";
import { formatJam, formatTanggal, formatUmur, hitungUmur } from "@/lib/time";
import { BannerVersi, DialogAlasan, DialogBuangKoreksi, DialogPengesahan } from "./pengesahan";
import { StatusPemeriksaanBadge } from "./status-badge";
import { TabAnamnesis } from "./tab-anamnesis";
import { TabConsent } from "./tab-consent";
import { TabIdentitas } from "./tab-identitas";
import { TabOdontogram } from "./tab-odontogram";
import { TabTindakLanjut } from "./tab-tindak-lanjut";
import { PanelPembayaran } from "./panel-pembayaran";
import { TabTindakan } from "./tab-tindakan";
import type { DataWorkspace, IsiWorkspace, PasienWorkspace } from "./tipe";
import { useAutosave, type StatusSimpan } from "./use-autosave";

function IkonGigi({ className }: { className?: string }) {
  return <LogoMark className={cn("text-current", className)} />;
}

const TAB: { id: string; label: string; icon: LucideIcon | typeof IkonGigi }[] = [
  { id: "identitas", label: "Identitas", icon: IdCard },
  { id: "anamnesis", label: "Anamnesis", icon: ClipboardList },
  { id: "odontogram", label: "Odontogram", icon: IkonGigi },
  { id: "consent", label: "Informed Consent", icon: FileSignature },
  { id: "tindak-lanjut", label: "Tindak Lanjut", icon: CalendarClock },
  { id: "tindakan", label: "Tindakan", icon: Stethoscope },
];

function Info({ label, children, mono }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 border-border pendek:max-w-72 @min-[1100px]:border-l @min-[1100px]:px-5 @min-[1100px]:first:border-l-0 @min-[1100px]:first:pl-0">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className={cn("truncate text-panel font-semibold pendek:text-body", mono && "font-mono text-body")}>
        {children}
      </dd>
    </div>
  );
}

function Indikator({
  status,
  zona,
  onUlang,
}: {
  status: StatusSimpan;
  zona: DataWorkspace["zona"];
  onUlang: () => void;
}) {
  if (status.jenis === "menyimpan") {
    return (
      <span className="flex items-center gap-2 text-muted-foreground">
        <Loader2 aria-hidden className="size-4 animate-spin" /> Menyimpan…
      </span>
    );
  }
  if (status.jenis === "belum") return <span className="text-muted-foreground">Belum disimpan</span>;
  if (status.jenis === "tersimpan") {
    return (
      <span className="flex items-center gap-2 text-muted-foreground">
        <Check aria-hidden className="size-4 text-success" /> Tersimpan pukul {formatJam(new Date(status.waktu), zona)}
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2 font-medium text-danger">
      <AlertCircle aria-hidden className="size-4" />{" "}
      {status.jenis === "konflik" ? status.pesan : `Gagal menyimpan: ${status.pesan}`}
      {status.jenis === "gagal" ? (
        <Button type="button" variant="outline" size="sm" onClick={onUlang}>
          <RotateCcw /> Coba lagi
        </Button>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={() => window.location.reload()}>
          <RotateCcw /> Muat ulang
        </Button>
      )}
    </span>
  );
}

export function Workspace({ data }: { data: DataWorkspace }) {
  const readOnly = data.versi.status !== "DRAF" || !!data.batal;
  const koreksi = !readOnly && data.versi.jenis === "KOREKSI";
  const versiBerlaku = data.daftarVersi.find((v) => v.status === "DISAHKAN")?.nomor;
  // Dokumen pemeriksaan final selalu memakai versi yang berlaku; draf koreksi tidak dicetak sebagai dokumen.
  const catatanDokumen = data.batal
    ? "Dokumen ditandai dibatalkan"
    : data.status === "DRAF"
      ? "Dokumen draf ditandai DRAF dan memakai isi yang sudah tersimpan"
      : koreksi
        ? `Koreksi versi ${data.versi.nomor} belum disahkan; dokumen memakai versi ${versiBerlaku ?? data.versi.nomor - 1} yang berlaku`
        : `Versi ${versiBerlaku ?? data.versi.nomor} yang berlaku`;
  const [isi, setIsi] = React.useState<IsiWorkspace>(data.isi);
  const [pasien, setPasien] = React.useState<PasienWorkspace>(data.pasien);
  const [tab, setTab] = React.useState<string>(data.tabAwal);
  // Daftar consent hidup di workspace agar consent yang baru dicatat tetap tampil setelah berpindah tab;
  // data server yang lebih baru (muat ulang halaman) tetap menggantikannya.
  const [consent, setConsent] = React.useState(data.consent);
  const [consentServer, setConsentServer] = React.useState(data.consent);
  if (data.consent !== consentServer) {
    setConsentServer(data.consent);
    setConsent(data.consent);
  }
  const [consentKotor, setConsentKotor] = React.useState(false);
  const [bayarKotor, setBayarKotor] = React.useState(false);
  const [dialog, setDialog] = React.useState<"sahkan" | "koreksi" | "batal" | "buang" | null>(null);
  const autosave = useAutosave(data.id, data.revisi, data.disimpanAt, !readOnly);
  const { daftarkan, simpan, ubah: kirim, flush, revisiKini } = autosave;

  React.useEffect(() => {
    daftarkan(data.isi);
  }, [daftarkan, data.isi]);

  const ubah = React.useCallback(
    (patch: Partial<IsiWorkspace> | ((lama: IsiWorkspace) => Partial<IsiWorkspace>)) => {
      setIsi((lama) => {
        const baru = { ...lama, ...(typeof patch === "function" ? patch(lama) : patch) };
        kirim(baru);
        return baru;
      });
    },
    [kirim],
  );

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void simpan();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [simpan]);

  const umur = hitungUmur(pasien.tanggalLahir, new Date(isi.waktuKunjungan), data.zona);
  const belumAman = autosave.status.jenis !== "tersimpan";
  const err = autosave.status.jenis === "gagal" ? autosave.status.field : undefined;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <UnsavedGuard aktif={(!readOnly && belumAman) || consentKotor || bayarKotor} />
      <nav aria-label="Lokasi" className="mb-2 text-caption text-muted-foreground">
        <Link href="/rekam-medis" className="hover:text-foreground hover:underline">
          Rekam Medis
        </Link>{" "}
        / Pemeriksaan
      </nav>
      <header className="@container mb-5 flex flex-col gap-4 rounded-panel border border-border bg-surface p-5 pendek:mb-3 pendek:gap-3 pendek:p-4">
        <div className="flex flex-wrap items-center gap-4 pendek:gap-3">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-surface-selected text-section font-semibold text-primary-text pendek:size-10 pendek:text-body">
            {inisial(pasien.nama)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="truncate text-[26px] leading-8 font-semibold tracking-[-0.02em] pendek:text-[20px] pendek:leading-7">
                {pasien.nama}
              </h1>
              <StatusPemeriksaanBadge status={data.status} koreksi={koreksi} />
            </div>
            <p className="mt-1 text-body text-muted-foreground pendek:mt-0 pendek:text-caption">
              Kunjungan ke-{data.nomorKunjungan} · {formatTanggal(new Date(isi.waktuKunjungan), data.zona, "panjang")}{" "}
              {formatJam(new Date(isi.waktuKunjungan), data.zona)} · Dokter pelaksana: {data.dokter.nama}
            </p>
          </div>
          <MenuDokumen
            label={data.status === "DRAF" && !data.batal ? "Dokumen draf" : "Dokumen"}
            catatan={catatanDokumen}
            item={daftarDokumenPemeriksaan(
              {
                id: data.id,
                adaOdontogram: !!data.odontogram.dentisi,
                adaTindakan: isi.tindakan.some((t) => t.nama.trim()),
                adaPembayaran: !!data.pembayaran,
                consent,
                drafConsentAktif: !data.batal && (data.status === "DRAF" || koreksi),
                batal: !!data.batal,
              },
              null,
            )}
          />
          <Button asChild variant="outline">
            <Link href={`/pasien/${pasien.id}`}>
              <UserRound /> Detail pasien
            </Link>
          </Button>
        </div>
        <dl className="grid grid-cols-2 gap-x-5 gap-y-3 border-t border-border pt-4 pendek:flex pendek:flex-wrap pendek:gap-x-6 pendek:gap-y-2 pendek:pt-3 @min-[700px]:grid-cols-3 @min-[1100px]:grid-cols-6 @min-[1100px]:gap-x-0">
          <Info label="No. RM" mono>
            {pasien.nomorRm}
          </Info>
          <Info label="Usia">{formatUmur(umur)}</Info>
          <Info label="Jenis kelamin">
            {pasien.jenisKelamin ? JENIS_KELAMIN[pasien.jenisKelamin as keyof typeof JENIS_KELAMIN] : "—"}
          </Info>
          <Info label="Jenis pasien">{pasien.jenisPasien}</Info>
          <Info label="Kontak">{pasien.kontak || "—"}</Info>
          <Info label="Alergi">
            {pasien.alergiStatus === "ADA" ? (
              <span
                className="flex items-center gap-1.5 text-danger"
                title={pasien.alergi ?? undefined}
                data-alergi="ada"
              >
                <AlertCircle aria-hidden className="size-4 shrink-0" />
                <span className="truncate">{pasien.alergi}</span>
              </span>
            ) : pasien.alergiStatus === "BELUM_DIKETAHUI" ? (
              <span
                className="flex items-center gap-1.5 text-warning"
                title="Tanyakan dan perbarui riwayat alergi di tab Identitas sebelum tindakan."
                data-alergi="belum"
              >
                <AlertCircle aria-hidden className="size-4 shrink-0" />
                Belum diketahui
              </span>
            ) : (
              "Tidak ada"
            )}
          </Info>
        </dl>
      </header>

      <BannerVersi data={data} onBuatKoreksi={() => setDialog("koreksi")} />

      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v);
          void simpan();
        }}
        className="flex-1"
      >
        <TabsList aria-label="Bagian pemeriksaan">
          {TAB.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>
              <t.icon aria-hidden className="size-4" />
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="pb-6">
          <TabsContent value="identitas">
            <TabIdentitas
              data={data}
              isi={isi}
              ubah={ubah}
              pasien={pasien}
              setPasien={setPasien}
              readOnly={readOnly}
              waktuTerkunci={koreksi}
              error={err}
            />
          </TabsContent>
          <TabsContent value="anamnesis">
            <TabAnamnesis isi={isi} ubah={ubah} sumberIcd={data.sumberIcd} readOnly={readOnly} error={err} />
          </TabsContent>
          <TabsContent value="odontogram">
            <TabOdontogram
              pemeriksaanId={data.id}
              awal={data.odontogram}
              kamus={data.kamusKondisi}
              riwayat={data.odontogramLalu}
              umur={umur}
              zona={data.zona}
              readOnly={readOnly}
            />
          </TabsContent>
          <TabsContent value="consent">
            <TabConsent
              pemeriksaanId={data.id}
              awal={consent}
              onDaftar={setConsent}
              template={data.templateConsent}
              statusPemeriksaan={data.status}
              koreksi={koreksi}
              namaPasien={pasien.nama}
              zona={data.zona}
              onKotor={setConsentKotor}
              diagnosisKunjungan={[...isi.diagnosis]
                .sort((x, y) => (x.peran === "UTAMA" ? -1 : y.peran === "UTAMA" ? 1 : 0))
                .map((d) => (d.kode ? `${d.kode} ${d.nama}` : d.nama))
                .join("; ")}
              tindakanKunjungan={isi.tindakan
                .filter((t) => t.nama.trim())
                .map((t) => ({
                  kunci: t.kunci,
                  nama: t.nama.trim(),
                  gigiFdi: t.gigiFdi ? Number(t.gigiFdi) : null,
                  jumlah: Number(t.jumlah) || 1,
                  memerlukanConsent: t.memerlukanConsent,
                }))}
              simpanTindakan={flush}
            />
          </TabsContent>
          <TabsContent value="tindak-lanjut">
            <TabTindakLanjut
              isi={isi}
              ubah={ubah}
              sebelumnya={data.tindakLanjutSebelumnya}
              zona={data.zona}
              readOnly={readOnly}
              error={err}
            />
          </TabsContent>
          <TabsContent value="tindakan">
            <div className="flex flex-col gap-5">
              <TabTindakan isi={isi} ubah={ubah} master={data.masterTindakan} readOnly={readOnly} error={err} />
              <PanelPembayaran
                pemeriksaanId={data.id}
                awal={data.pembayaran}
                riwayatAwal={data.riwayatPembayaran}
                statusPemeriksaan={data.status}
                zona={data.zona}
                onKotor={setBayarKotor}
                tindakan={isi.tindakan}
                master={data.masterTindakan}
                kunjungan={{
                  nama: data.pasien.nama,
                  nomorRm: data.pasien.nomorRm,
                  nomorKunjungan: data.nomorKunjungan,
                  waktuKunjungan: isi.waktuKunjungan,
                }}
              />
            </div>
          </TabsContent>
        </div>
      </Tabs>

      {!readOnly && (
        <footer
          className={cn(
            "sticky bottom-0 flex flex-wrap items-center justify-between gap-3 -mx-5 -mb-10 mt-auto border-t border-border bg-background/85 px-5 py-3 backdrop-blur-xl lg:-mx-8 lg:px-8 2xl:-mx-10 2xl:px-10",
          )}
        >
          <div role="status" aria-live="polite" className="text-body">
            <Indikator status={autosave.status} zona={data.zona} onUlang={() => void simpan()} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {koreksi ? (
              <Button type="button" variant="ghost" onClick={() => setDialog("buang")}>
                <Trash2 /> Buang koreksi
              </Button>
            ) : (
              <Button type="button" variant="ghost" onClick={() => setDialog("batal")}>
                <XCircle /> Batalkan pemeriksaan
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => void simpan()}
              disabled={autosave.status.jenis === "konflik"}
              loading={autosave.status.jenis === "menyimpan"}
            >
              <Save /> Simpan draf
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={autosave.status.jenis === "konflik"}
              onClick={() => setDialog("sahkan")}
            >
              <FileCheck2 /> {koreksi ? "Sahkan koreksi" : "Finalisasi"}
            </Button>
          </div>
        </footer>
      )}
      <DialogPengesahan
        open={dialog === "sahkan"}
        onOpenChange={(o) => setDialog(o ? "sahkan" : null)}
        data={{ ...data, isi, pasien }}
        mode={koreksi ? "koreksi" : "finalisasi"}
        flush={flush}
        revisiKini={revisiKini}
        onBukaTab={setTab}
      />
      <DialogAlasan
        open={dialog === "koreksi" || dialog === "batal"}
        onOpenChange={(o) => !o && setDialog(null)}
        jenis={dialog === "batal" ? "batal" : "koreksi"}
        pemeriksaanId={data.id}
      />
      <DialogBuangKoreksi
        open={dialog === "buang"}
        onOpenChange={(o) => setDialog(o ? "buang" : null)}
        pemeriksaanId={data.id}
      />
    </div>
  );
}
