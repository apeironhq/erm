import { PageHeader } from "@/components/shell/page-header";
import { appVersion } from "@/lib/env";
import { PengaturanTampilan } from "./tampilan";

export default function PengaturanPage() {
  return (
    <>
      <PageHeader title="Pengaturan" />
      <div className="grid gap-8 md:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Kategori pengaturan" className="flex gap-1 md:flex-col">
          <a
            href="#tampilan"
            className="rounded-field bg-surface-selected px-3 py-2 text-body font-medium text-primary-text"
          >
            Tampilan
          </a>
          <a
            href="#tentang"
            className="rounded-field px-3 py-2 text-body text-muted-foreground hover:bg-surface-hover hover:text-foreground"
          >
            Tentang aplikasi
          </a>
        </nav>
        <div className="flex max-w-3xl flex-col gap-10">
          <section id="tampilan" aria-labelledby="judul-tampilan" className="flex flex-col gap-4">
            <div>
              <h2 id="judul-tampilan" className="text-section font-semibold">
                Tampilan
              </h2>
              <p className="text-body text-muted-foreground">
                Tema berlaku untuk seluruh halaman dan tersimpan di komputer ini.
              </p>
            </div>
            <PengaturanTampilan />
          </section>
          <section
            id="tentang"
            aria-labelledby="judul-tentang"
            className="flex flex-col gap-4 border-t border-border pt-8"
          >
            <h2 id="judul-tentang" className="text-section font-semibold">
              Tentang aplikasi
            </h2>
            <dl className="grid max-w-md grid-cols-[max-content_1fr] gap-x-8 gap-y-2 text-body">
              <dt className="text-muted-foreground">Aplikasi</dt>
              <dd>BrinaDental ERM</dd>
              <dt className="text-muted-foreground">Versi</dt>
              <dd className="font-mono tabular">{appVersion()}</dd>
              <dt className="text-muted-foreground">Penyimpanan</dt>
              <dd>Rekam medis tersimpan secara lokal</dd>
            </dl>
            <p className="text-caption text-muted-foreground">Dental Records, Simplified.</p>
          </section>
        </div>
      </div>
    </>
  );
}
