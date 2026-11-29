import { UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { FilterBar } from "@/components/shell/filter-bar";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatJam, formatTanggal, formatUmur, hitungUmur, ZONA_DEFAULT } from "@/lib/time";
import { ambilPasien, cariPasien } from "@/server/pasien/service";
import { drafPasien } from "@/server/pemeriksaan/service";
import { profilPraktik } from "@/server/profil";
import { MulaiPemeriksaan } from "./mulai";

export const dynamic = "force-dynamic";

type Params = Promise<{ pasien?: string; q?: string }>;

function Lokasi() {
  return (
    <nav aria-label="Lokasi" className="mb-2 text-caption text-muted-foreground">
      <Link href="/rekam-medis" className="hover:text-foreground hover:underline">
        Rekam Medis
      </Link>{" "}
      / Pemeriksaan baru
    </nav>
  );
}

export default async function PemeriksaanBaruPage({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const profil = await profilPraktik();
  const zona = profil?.zonaWaktu ?? ZONA_DEFAULT;
  const pasien = sp.pasien ? await ambilPasien(sp.pasien) : null;

  if (pasien) {
    const draf = await drafPasien(pasien.id);
    return (
      <>
        <Lokasi />
        <PageHeader title="Pemeriksaan baru" description="Konfirmasi pasien sebelum memulai pemeriksaan." />
        <section
          aria-labelledby="judul-pasien"
          className="flex max-w-3xl flex-col gap-5 rounded-panel border border-border bg-surface p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 id="judul-pasien" className="text-section font-semibold">
                {pasien.nama}
              </h2>
              <p className="text-body text-muted-foreground">
                <span className="font-mono text-foreground">{pasien.nomorRm}</span> ·{" "}
                {formatUmur(hitungUmur(pasien.tanggalLahir, new Date(), zona))} · {pasien.jenisPasien.nama}
              </p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/rekam-medis/baru">Ganti pasien</Link>
            </Button>
          </div>
          {!pasien.aktif && (
            <Alert
              tone="warning"
              title="Pasien nonaktif. Aktifkan kembali dari Data Pasien sebelum membuat pemeriksaan."
            />
          )}
          {pasien.alergiStatus === "ADA" && (
            <Alert tone="danger" title="Alergi">
              {pasien.alergi}
            </Alert>
          )}
          {pasien.alergiStatus === "BELUM_DIKETAHUI" && (
            <Alert tone="warning" title="Status alergi belum diketahui. Konfirmasi saat pemeriksaan." />
          )}
          {draf.length > 0 && (
            <Alert tone="info" title={`Pasien ini memiliki ${draf.length} draf pemeriksaan`}>
              <ul className="mt-1 flex flex-col gap-1">
                {draf.map((d) => (
                  <li key={d.id}>
                    <Link href={`/rekam-medis/${d.id}`} className="font-medium text-primary-text hover:underline">
                      Lanjutkan kunjungan ke-{d.nomorKunjungan}
                    </Link>{" "}
                    <span className="text-muted-foreground">
                      ({formatTanggal(d.waktuKunjungan, zona, "pendek")} {formatJam(d.waktuKunjungan, zona)})
                    </span>
                  </li>
                ))}
              </ul>
            </Alert>
          )}
          {pasien.aktif && <MulaiPemeriksaan pasienId={pasien.id} />}
        </section>
      </>
    );
  }

  const q = (sp.q ?? "").slice(0, 100);
  const hasil = q ? await cariPasien({ q, status: "aktif", cursor: null }) : null;
  return (
    <>
      <Lokasi />
      <PageHeader
        title="Pemeriksaan baru"
        description="Pilih pasien yang terdaftar atau daftarkan pasien baru."
        actions={
          <Button asChild variant="outline">
            <Link href="/pasien/baru?lanjut=pemeriksaan">
              <UserPlus /> Daftarkan pasien baru
            </Link>
          </Button>
        }
      />
      <FilterBar q={q} labelCari="Cari pasien" placeholder="Cari nama, nomor RM, atau NIK (16 digit)" fokus />
      <div className="rounded-panel border border-border bg-surface">
        {!hasil ? (
          <EmptyState
            icon={Users}
            title="Cari pasien"
            description="Ketik nama, nomor RM, atau NIK untuk memilih pasien."
          />
        ) : hasil.data.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Pasien tidak ditemukan"
            description={`Tidak ada pasien aktif yang cocok dengan “${q}”.`}
            action={
              <Button asChild variant="primary">
                <Link href="/pasien/baru?lanjut=pemeriksaan">
                  <UserPlus /> Daftarkan pasien baru
                </Link>
              </Button>
            }
          />
        ) : (
          <Table>
            <TableCaption>Hasil pencarian pasien</TableCaption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-36">No. RM</TableHead>
                <TableHead>Nama pasien</TableHead>
                <TableHead className="w-44">Umur</TableHead>
                <TableHead className="w-32">Alergi</TableHead>
                <TableHead className="w-24 text-right">
                  <span className="sr-only">Aksi</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {hasil.data.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono tabular">{p.nomorRm}</TableCell>
                  <TableCell className="font-medium">{p.nama}</TableCell>
                  <TableCell className="tabular">{formatUmur(hitungUmur(p.tanggalLahir, new Date(), zona))}</TableCell>
                  <TableCell>
                    {p.alergiStatus === "ADA" ? (
                      <Badge tone="danger">Ada alergi</Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/rekam-medis/baru?pasien=${p.id}`} aria-label={`Pilih ${p.nama}`}>
                        Pilih
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </>
  );
}
