import Link from "next/link";
import { PanelBackup } from "@/components/backup/panel-backup";
import { VerifikasiAudit } from "@/components/backup/verifikasi-audit";
import { PanelPembaruan } from "@/components/pembaruan/panel-pembaruan";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { formatUkuran } from "@/lib/backup";
import { formatAngka } from "@/lib/format";
import { pengaturanBackup, riwayatBackup, statusBackup } from "@/server/backup/service";
import { infoBackup } from "@/server/main-bridge";
import { statusDatabase } from "@/server/status-db";
import { appVersion } from "@/lib/env";
import { isZonaPraktik, ZONA_DEFAULT, ZONA_PRAKTIK } from "@/lib/time";
import { profilPraktik } from "@/server/profil";
import { FormKeamanan } from "./keamanan";
import { FormProfil } from "./profil";
import { PengaturanTampilan } from "./tampilan";

export const dynamic = "force-dynamic";

const KATEGORI = [
  { id: "profil", label: "Profil dokter & praktik" },
  { id: "tampilan", label: "Tampilan" },
  { id: "keamanan", label: "Keamanan" },
  { id: "backup", label: "Backup & pemulihan" },
  { id: "audit", label: "Audit" },
  { id: "database", label: "Status database" },
  { id: "tentang", label: "Tentang & pembaruan" },
];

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
      className="flex scroll-mt-6 flex-col gap-5 border-t border-border pt-8 first:border-t-0 first:pt-0"
    >
      <div>
        <h2 id={`judul-${id}`} className="text-section font-semibold">
          {judul}
        </h2>
        {deskripsi && <p className="text-body text-muted-foreground">{deskripsi}</p>}
      </div>
      {children}
    </section>
  );
}

export default async function PengaturanPage() {
  const profil = await profilPraktik();
  if (!profil) return null;
  const [pb, statusB, riwayatB, statusDb] = await Promise.all([
    pengaturanBackup(),
    statusBackup(),
    riwayatBackup(15),
    statusDatabase(),
  ]);
  const info = await infoBackup(pb.lokasi).catch(() => null);
  const zona = isZonaPraktik(profil.zonaWaktu) ? profil.zonaWaktu : ZONA_DEFAULT;
  return (
    <>
      <PageHeader title="Pengaturan" />
      <div className="grid gap-8 md:grid-cols-[200px_minmax(0,1fr)]">
        <nav
          aria-label="Kategori pengaturan"
          className="flex flex-wrap gap-1 md:sticky md:top-0 md:flex-col md:self-start"
        >
          {KATEGORI.map((k) => (
            <a
              key={k.id}
              href={`#${k.id}`}
              className="rounded-field px-3 py-2 text-body text-muted-foreground hover:bg-surface-hover hover:text-foreground"
            >
              {k.label}
            </a>
          ))}
        </nav>
        <div className="flex max-w-3xl flex-col gap-10">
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
          <Bagian
            id="tampilan"
            judul="Tampilan"
            deskripsi="Tema berlaku untuk seluruh halaman dan tersimpan di komputer ini."
          >
            <PengaturanTampilan />
          </Bagian>
          <Bagian id="keamanan" judul="Keamanan">
            <FormKeamanan idleMenit={profil.idleMenit} />
          </Bagian>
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
          <Bagian
            id="audit"
            judul="Audit"
            deskripsi="Catatan aktivitas penting yang saling terhubung dengan sidik SHA-256 sehingga perubahan di luar aplikasi dapat terdeteksi."
          >
            <div>
              <Button asChild variant="outline" size="sm">
                <Link href="/pengaturan/audit">Lihat catatan audit</Link>
              </Button>
            </div>
            <VerifikasiAudit />
          </Bagian>
          <Bagian id="database" judul="Status database">
            {statusDb.terhubung ? (
              <dl className="grid max-w-xl grid-cols-[max-content_1fr] gap-x-8 gap-y-2 text-body" data-status-db>
                <dt className="text-muted-foreground">Koneksi</dt>
                <dd>Terhubung (lokal)</dd>
                <dt className="text-muted-foreground">PostgreSQL</dt>
                <dd className="font-mono">{statusDb.versiPostgres}</dd>
                <dt className="text-muted-foreground">Ukuran data</dt>
                <dd>{formatUkuran(statusDb.ukuran)}</dd>
                <dt className="text-muted-foreground">Versi skema</dt>
                <dd className="font-mono text-table">
                  {statusDb.versiSkema} ({statusDb.jumlahMigrasi} migrasi)
                </dd>
                <dt className="text-muted-foreground">Isi</dt>
                <dd>
                  {formatAngka(statusDb.jumlah.pasien)} pasien · {formatAngka(statusDb.jumlah.pemeriksaan)} pemeriksaan
                  · {formatAngka(statusDb.jumlah.audit)} catatan audit
                </dd>
                {info && (
                  <>
                    <dt className="text-muted-foreground">Folder backup bawaan</dt>
                    <dd className="font-mono text-table break-all">{info.folderBawaan}</dd>
                  </>
                )}
              </dl>
            ) : (
              <Alert tone="danger" title="Database lokal tidak terhubung">
                Data tidak diubah. Tutup dan buka kembali aplikasi, atau pilih Coba lagi pada layar pemulihan.
              </Alert>
            )}
          </Bagian>
          <Bagian id="tentang" judul="Tentang & pembaruan">
            <dl className="grid max-w-md grid-cols-[max-content_1fr] gap-x-8 gap-y-2 text-body">
              <dt className="text-muted-foreground">Aplikasi</dt>
              <dd>BrinaDental ERM</dd>
              <dt className="text-muted-foreground">Versi</dt>
              <dd className="font-mono tabular">{appVersion()}</dd>
              <dt className="text-muted-foreground">Zona waktu praktik</dt>
              <dd>{ZONA_PRAKTIK[profil.zonaWaktu]}</dd>
              <dt className="text-muted-foreground">Penyimpanan</dt>
              <dd>Rekam medis tersimpan secara lokal</dd>
            </dl>
            <p className="text-caption text-muted-foreground">Dental Records, Simplified.</p>
            <PanelPembaruan />
          </Bagian>
        </div>
      </div>
    </>
  );
}
