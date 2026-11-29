import { PageHeader } from "@/components/shell/page-header";
import { appVersion } from "@/lib/env";
import { ZONA_PRAKTIK } from "@/lib/time";
import { profilPraktik } from "@/server/profil";
import { FormKeamanan } from "./keamanan";
import { FormProfil } from "./profil";
import { PengaturanTampilan } from "./tampilan";

export const dynamic = "force-dynamic";

const KATEGORI = [
  { id: "profil", label: "Profil dokter & praktik" },
  { id: "tampilan", label: "Tampilan" },
  { id: "keamanan", label: "Keamanan" },
  { id: "tentang", label: "Tentang aplikasi" },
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
          <Bagian id="tentang" judul="Tentang aplikasi">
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
          </Bagian>
        </div>
      </div>
    </>
  );
}
