import {
  Activity,
  BookOpen,
  CloudUpload,
  Database,
  DatabaseBackup,
  FileSignature,
  Info,
  KeyRound,
  Palette,
  Printer,
  ScrollText,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { pengesahanTemplateConsent } from "@/server/consent/template";
import { PanelBackup } from "@/components/backup/panel-backup";
import { VerifikasiAudit } from "@/components/backup/verifikasi-audit";
import { PanelPembaruan } from "@/components/pembaruan/panel-pembaruan";
import { PanelPrinter } from "@/components/printer/panel-printer";
import { PanelSatusehat } from "@/components/satusehat/panel-satusehat";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { cn } from "@/lib/cn";
import { AMBANG_RUANG_DISK, formatUkuran, ruangDiskRendah } from "@/lib/backup";
import { formatAngka } from "@/lib/format";
import { pengaturanBackup, riwayatBackup, statusBackup } from "@/server/backup/service";
import { infoBackup, perlindunganDisk, ruangDiskData } from "@/server/main-bridge";
import { statusDatabase } from "@/server/status-db";
import { appVersion } from "@/lib/env";
import { isZonaPraktik, ZONA_DEFAULT, ZONA_PRAKTIK } from "@/lib/time";
import { profilPraktik } from "@/server/profil";
import { konfigurasiSatusehat, ringkasanOutbox } from "@/server/satusehat/service";
import { FormKeamanan } from "./keamanan";
import { TemplateConsent } from "./template-consent";
import { FormProfil } from "./profil";
import { PengaturanTampilan } from "./tampilan";

export const dynamic = "force-dynamic";

const KATEGORI: { id: string; label: string; grup: string; ikon: LucideIcon }[] = [
  { id: "profil", label: "Profil dokter & praktik", grup: "Praktik", ikon: UserRound },
  { id: "tampilan", label: "Tampilan", grup: "Praktik", ikon: Palette },
  { id: "keamanan", label: "Keamanan", grup: "Praktik", ikon: KeyRound },
  { id: "printer", label: "Printer & struk", grup: "Praktik", ikon: Printer },
  { id: "consent", label: "Formulir consent", grup: "Praktik", ikon: FileSignature },
  { id: "backup", label: "Backup & pemulihan", grup: "Data", ikon: DatabaseBackup },
  { id: "database", label: "Status database", grup: "Data", ikon: Database },
  { id: "audit", label: "Audit", grup: "Data", ikon: ScrollText },
  { id: "satusehat", label: "Integrasi SATUSEHAT", grup: "Integrasi", ikon: CloudUpload },
  { id: "tentang", label: "Tentang & pembaruan", grup: "Sistem", ikon: Info },
];

function Ubin({ label, children, mono }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="sub-kartu gap-1.5 p-4">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className={cn("text-body font-medium", mono ? "font-mono text-table break-all" : "text-pretty break-words")}>
        {children}
      </dd>
    </div>
  );
}

function Bagian({
  id,
  judul,
  deskripsi,
  children,
}: {
  id: string;
  judul: string;
  deskripsi?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`judul-${id}`}
      className="muncul flex flex-col gap-6 rounded-panel border border-border bg-surface p-6 lg:p-7"
    >
      <div>
        <h2 id={`judul-${id}`} className="text-section font-semibold tracking-[-0.01em]">
          {judul}
        </h2>
        {deskripsi && <p className="mt-1 text-body text-muted-foreground">{deskripsi}</p>}
      </div>
      {children}
    </section>
  );
}

export default async function PengaturanPage({ searchParams }: { searchParams: Promise<{ bagian?: string }> }) {
  const { bagian: diminta } = await searchParams;
  const aktif = KATEGORI.some((k) => k.id === diminta) ? diminta! : "profil";
  const profil = await profilPraktik();
  if (!profil) return null;
  // Hanya bagian yang sedang dibuka yang tampil, jadi hanya datanya yang dimuat. Memuat semua bagian sekaligus
  // (pemindaian folder backup, hitungan database, antrean SATUSEHAT) membuat setiap klik kategori terasa lambat.
  const templateConsent = aktif === "consent" ? await pengesahanTemplateConsent() : null;
  const backup = aktif === "backup";
  const database = aktif === "database";
  const satusehat = aktif === "satusehat";
  const [pb, statusB, riwayatB, statusDb, ssKonfig, ssAntrean] = await Promise.all([
    backup || database ? pengaturanBackup() : null,
    backup ? statusBackup() : null,
    backup ? riwayatBackup(15) : null,
    database ? statusDatabase() : null,
    satusehat ? konfigurasiSatusehat() : null,
    satusehat ? ringkasanOutbox() : null,
  ]);
  const [info, disk, ruang] = await Promise.all([
    pb ? infoBackup(pb.lokasi).catch(() => null) : null,
    database ? perlindunganDisk().catch(() => null) : null,
    database ? ruangDiskData().catch(() => null) : null,
  ]);
  const zona = isZonaPraktik(profil.zonaWaktu) ? profil.zonaWaktu : ZONA_DEFAULT;
  return (
    <>
      <PageHeader title="Pengaturan" />
      <div className="grid gap-6 md:grid-cols-[248px_minmax(0,1fr)]">
        <nav
          aria-label="Kategori pengaturan"
          className="flex flex-wrap gap-1 rounded-panel border border-border bg-surface p-3 md:sticky md:top-0 md:flex-col md:self-start"
        >
          {KATEGORI.map((k, i) => {
            const Ikon = k.ikon;
            const pilih = k.id === aktif;
            return (
              <div key={k.id} className="contents">
                {(i === 0 || KATEGORI[i - 1].grup !== k.grup) && (
                  <p
                    className={cn(
                      "hidden px-3 pb-1 text-caption font-medium text-muted-foreground md:block",
                      i > 0 && "mt-3",
                    )}
                  >
                    {k.grup}
                  </p>
                )}
                <Link
                  href={`/pengaturan?bagian=${k.id}`}
                  aria-current={pilih ? "page" : undefined}
                  className={cn(
                    "flex h-11 items-center gap-3 rounded-full px-3.5 text-body font-medium transition-colors",
                    pilih
                      ? "bg-primary-fill text-primary-on"
                      : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                  )}
                >
                  <Ikon aria-hidden className="size-[18px] shrink-0" />
                  {k.label}
                </Link>
              </div>
            );
          })}
        </nav>
        <div className="flex min-w-0 flex-col gap-5">
          {aktif === "profil" && (
            <Bagian
              id="profil"
              judul="Profil dokter & praktik"
              deskripsi="Dipakai untuk pemeriksaan baru. Catatan yang sudah disahkan tetap menyimpan identitas saat itu."
            >
              <FormProfil
                awal={{
                  namaDokter: profil.namaDokter,
                  str: profil.str ?? "",
                  sip: profil.sip ?? "",
                  namaPraktik: profil.namaPraktik,
                  alamatPraktik: profil.alamatPraktik,
                  teleponPraktik: profil.teleponPraktik ?? "",
                  zonaWaktu: profil.zonaWaktu,
                }}
                logoVersi={profil.punyaLogo ? profil.updatedAt.getTime() : null}
              />
            </Bagian>
          )}
          {aktif === "tampilan" && (
            <Bagian
              id="tampilan"
              judul="Tampilan"
              deskripsi="Tema berlaku untuk seluruh halaman dan tersimpan di komputer ini."
            >
              <PengaturanTampilan />
            </Bagian>
          )}
          {aktif === "keamanan" && (
            <Bagian id="keamanan" judul="Keamanan">
              <FormKeamanan idleMenit={profil.idleMenit} />
            </Bagian>
          )}
          {aktif === "printer" && (
            <Bagian
              id="printer"
              judul="Printer & struk"
              deskripsi="Printer, ukuran kertas, dan jumlah salinan untuk bukti pembayaran. Pengaturan ini berlaku untuk komputer ini."
            >
              <PanelPrinter />
            </Bagian>
          )}
          {templateConsent && (
            <Bagian
              id="consent"
              judul="Formulir consent"
              deskripsi="Pengesahan isi formulir persetujuan tindakan oleh dokter penanggung jawab klinik."
            >
              <TemplateConsent status={templateConsent} namaDokter={profil.namaDokter} />
            </Bagian>
          )}
          {backup && pb && statusB && riwayatB && (
            <Bagian
              id="backup"
              judul="Backup & pemulihan"
              deskripsi="Backup dienkripsi dengan kunci yang dibuka oleh kata sandi backup. Simpan salinan di drive lain."
            >
              <PanelBackup
                zona={zona}
                data={{
                  pengaturan: {
                    lokasi: pb.lokasi,
                    otomatis: pb.otomatis,
                    retensiHarian: pb.retensiHarian,
                    retensiMingguan: pb.retensiMingguan,
                  },
                  info,
                  status: statusB,
                  riwayat: riwayatB,
                }}
              />
            </Bagian>
          )}
          {satusehat && ssAntrean && (
            <Bagian
              id="satusehat"
              judul="Integrasi SATUSEHAT"
              deskripsi="Pemeriksaan yang disahkan dikirim ke SATUSEHAT saat internet tersedia. Statusnya terpisah dari status medis dan pembayaran."
            >
              <PanelSatusehat
                zona={zona}
                data={{
                  konfigurasi: ssKonfig && {
                    organizationId: ssKonfig.organizationId,
                    lokasiId: ssKonfig.lokasiId,
                    practitionerIhs: ssKonfig.practitionerIhs,
                    clientId: ssKonfig.clientId,
                    adaSecret: ssKonfig.adaSecret,
                    diujiAt: ssKonfig.diujiAt?.toISOString() ?? null,
                    hasilUji: ssKonfig.hasilUji,
                  },
                  jumlah: ssAntrean.jumlah,
                  bermasalah: ssAntrean.bermasalah.map((b) => ({
                    pemeriksaanId: b.pemeriksaanId,
                    status: b.status,
                    error: b.errorRingkas,
                    nama: b.pemeriksaan.pasien.nama,
                    nomorRm: b.pemeriksaan.pasien.nomorRm,
                    waktuKunjungan: b.pemeriksaan.waktuKunjungan.toISOString(),
                  })),
                }}
              />
            </Bagian>
          )}
          {aktif === "audit" && (
            <Bagian
              id="audit"
              judul="Audit"
              deskripsi="Catatan aktivitas penting yang dikunci berurutan, sehingga perubahan di luar aplikasi dapat terdeteksi."
            >
              <div className="grid items-start gap-5 xl:grid-cols-2">
                <div className="sub-kartu h-full">
                  <h3 className="text-panel font-semibold">Catatan aktivitas</h3>
                  <p className="text-body text-muted-foreground">
                    Telusuri siapa melakukan apa dan kapan, dengan filter kategori dan periode.
                  </p>
                  <div className="mt-auto">
                    <Button asChild variant="outline">
                      <Link href="/pengaturan/audit">
                        <Activity /> Lihat catatan audit
                      </Link>
                    </Button>
                  </div>
                </div>
                <div className="sub-kartu h-full">
                  <h3 className="text-panel font-semibold">Keutuhan catatan audit</h3>
                  <p className="text-body text-muted-foreground">
                    Periksa bahwa tidak ada catatan yang diubah atau dihapus di luar aplikasi.
                  </p>
                  <VerifikasiAudit />
                </div>
              </div>
            </Bagian>
          )}
          {database && statusDb && (
            <Bagian id="database" judul="Status database">
              {statusDb.terhubung ? (
                <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-status-db>
                  <Ubin label="Koneksi">Terhubung (lokal)</Ubin>
                  <Ubin label="Versi mesin database" mono>
                    {statusDb.versiPostgres}
                  </Ubin>
                  <Ubin label="Ukuran data">{formatUkuran(statusDb.ukuran)}</Ubin>
                  <Ubin label="Versi struktur data" mono>
                    {statusDb.versiSkema} ({statusDb.jumlahMigrasi} pembaruan)
                  </Ubin>
                  <Ubin label="Isi">
                    {formatAngka(statusDb.jumlah.pasien)} pasien · {formatAngka(statusDb.jumlah.pemeriksaan)}{" "}
                    pemeriksaan · {formatAngka(statusDb.jumlah.audit)} catatan audit
                  </Ubin>
                  {ruang && (
                    <Ubin label={`Ruang kosong drive ${ruang.drive}`}>
                      <span data-ruang-disk={ruangDiskRendah(ruang.bebas) ? "rendah" : "cukup"}>
                        {formatUkuran(ruang.bebas)}
                        {ruangDiskRendah(ruang.bebas) &&
                          `. Di bawah ${formatUkuran(AMBANG_RUANG_DISK)}; kosongkan ruang agar backup dan pembaruan tetap berhasil`}
                      </span>
                    </Ubin>
                  )}
                  <Ubin label={disk?.drive ? `BitLocker drive ${disk.drive}` : "BitLocker drive data"}>
                    <span
                      data-perlindungan-disk={disk?.aktif === true ? "aktif" : disk?.aktif === false ? "mati" : "?"}
                    >
                      {disk?.aktif === true
                        ? "Aktif"
                        : disk?.aktif === false
                          ? "Tidak aktif. Aktifkan lewat Pengaturan Windows › Privasi & keamanan"
                          : "Belum dapat dipastikan. Periksa di Pengaturan Windows"}
                    </span>
                  </Ubin>
                  {info && (
                    <Ubin label="Folder backup bawaan" mono>
                      {info.folderBawaan}
                    </Ubin>
                  )}
                </dl>
              ) : (
                <Alert tone="danger" title="Database lokal tidak terhubung">
                  Data tidak diubah. Tutup dan buka kembali aplikasi, atau pilih Coba lagi pada layar pemulihan.
                </Alert>
              )}
            </Bagian>
          )}
          {aktif === "tentang" && (
            <Bagian id="tentang" judul="Tentang & pembaruan">
              <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Ubin label="Aplikasi">BrinaDental ERM</Ubin>
                <Ubin label="Versi" mono>
                  {appVersion()}
                </Ubin>
                <Ubin label="Zona waktu praktik">{ZONA_PRAKTIK[profil.zonaWaktu]}</Ubin>
                <Ubin label="Penyimpanan">Rekam medis tersimpan lokal</Ubin>
              </dl>
              <div className="sub-kartu flex-row flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <h3 className="text-panel font-semibold">Panduan penggunaan</h3>
                  <p className="text-body text-muted-foreground">
                    Penyiapan, pemeriksaan harian, backup, dan langkah bila terjadi masalah.
                  </p>
                </div>
                <Button asChild variant="outline">
                  <Link href="/panduan">
                    <BookOpen /> Buka panduan
                  </Link>
                </Button>
              </div>
              <div className="sub-kartu">
                <h3 className="text-panel font-semibold">Pembaruan aplikasi</h3>
                <PanelPembaruan />
              </div>
              <p className="text-caption text-muted-foreground">Dental Records, Simplified.</p>
            </Bagian>
          )}
        </div>
      </div>
    </>
  );
}
