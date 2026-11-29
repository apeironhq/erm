import { SearchX, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { FilterBar } from "@/components/shell/filter-bar";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { JENIS_KELAMIN } from "@/lib/schemas/pasien";
import { formatUmur, hitungUmur, ZONA_DEFAULT } from "@/lib/time";
import { cariPasien, jumlahPasien } from "@/server/pasien/service";
import { profilPraktik } from "@/server/profil";

export const dynamic = "force-dynamic";

type Params = Promise<{ q?: string; status?: string; setelah?: string; cari?: string }>;

export default async function PasienPage({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 100);
  const status = sp.status === "nonaktif" || sp.status === "semua" ? sp.status : "aktif";
  const cursor = sp.setelah && /^[0-9a-f-]{36}$/i.test(sp.setelah) ? sp.setelah : null;
  const [hasil, jumlah, profil] = await Promise.all([
    cariPasien({ q, status, cursor }),
    jumlahPasien(),
    profilPraktik(),
  ]);
  const zona = profil?.zonaWaktu ?? ZONA_DEFAULT;
  const sekarang = new Date();
  const tautanBerikutnya = (id: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (status !== "aktif") p.set("status", status);
    p.set("setelah", id);
    return `/pasien?${p}`;
  };

  return (
    <>
      <PageHeader
        title="Data Pasien"
        description={`${jumlah.aktif} pasien aktif${jumlah.total > jumlah.aktif ? ` · ${jumlah.total - jumlah.aktif} nonaktif` : ""}`}
        actions={
          <Button asChild variant="primary">
            <Link href="/pasien/baru">
              <UserPlus /> Tambah pasien
            </Link>
          </Button>
        }
      />
      <FilterBar
        q={q}
        labelCari="Cari pasien"
        placeholder="Cari nama, nomor RM, atau NIK (16 digit)"
        fokus={sp.cari === "1"}
        dengarShortcut
        pilihan={[
          {
            param: "status",
            label: "Status pasien",
            nilai: status,
            bawaan: "aktif",
            opsi: [
              { value: "aktif", label: "Pasien aktif" },
              { value: "nonaktif", label: "Nonaktif" },
              { value: "semua", label: "Semua pasien" },
            ],
          },
        ]}
      />
      <div className="rounded-panel border border-border bg-surface">
        {jumlah.total === 0 ? (
          <EmptyState
            icon={Users}
            title="Belum ada pasien"
            description="Pasien yang didaftarkan akan muncul di sini."
            action={
              <Button asChild variant="primary">
                <Link href="/pasien/baru">
                  <UserPlus /> Tambah pasien
                </Link>
              </Button>
            }
          />
        ) : hasil.data.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="Tidak ada pasien yang cocok"
            description={
              q
                ? `Tidak ada pasien ${status === "aktif" ? "aktif " : ""}yang cocok dengan “${q}”.`
                : "Tidak ada pasien pada filter ini."
            }
          />
        ) : (
          <>
            {hasil.cocokNik && (
              <p className="border-b border-border px-4 py-2 text-caption text-muted-foreground">
                Hasil berdasarkan NIK yang sama persis.
              </p>
            )}
            <Table>
              <TableCaption>Daftar pasien</TableCaption>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-36">No. RM</TableHead>
                  <TableHead>Nama pasien</TableHead>
                  <TableHead className="w-44">Umur</TableHead>
                  <TableHead className="w-32">Jenis</TableHead>
                  <TableHead className="w-36">Alergi</TableHead>
                  <TableHead className="w-20 text-right">
                    <span className="sr-only">Aksi</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {hasil.data.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono tabular">{p.nomorRm}</TableCell>
                    <TableCell>
                      <Link href={`/pasien/${p.id}`} className="font-medium hover:text-primary-text hover:underline">
                        {p.nama}
                      </Link>
                      {!p.aktif && (
                        <Badge className="ml-2" tone="neutral">
                          Nonaktif
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="tabular">
                      {formatUmur(hitungUmur(p.tanggalLahir, sekarang, zona))}
                      {p.jenisKelamin && (
                        <span className="text-muted-foreground">
                          {" "}
                          · {JENIS_KELAMIN[p.jenisKelamin as keyof typeof JENIS_KELAMIN]?.[0]}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{p.jenisPasien}</TableCell>
                    <TableCell>
                      {p.alergiStatus === "ADA" ? (
                        <Badge tone="danger">Ada alergi</Badge>
                      ) : p.alergiStatus === "BELUM_DIKETAHUI" ? (
                        <span className="text-muted-foreground">Belum diketahui</span>
                      ) : (
                        <span className="text-muted-foreground">Tidak ada</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant="ghost" size="sm">
                        <Link href={`/pasien/${p.id}`} aria-label={`Lihat ${p.nama}`}>
                          Lihat
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </div>
      {(cursor || hasil.berikutnya) && (
        <div className="flex items-center justify-between pt-4 text-body">
          {cursor ? (
            <Link
              href={`/pasien?${new URLSearchParams({ ...(q ? { q } : {}), ...(status !== "aktif" ? { status } : {}) })}`}
              className="text-primary-text hover:underline"
            >
              Kembali ke awal daftar
            </Link>
          ) : (
            <span />
          )}
          {hasil.berikutnya && (
            <Button asChild variant="outline" size="sm">
              <Link href={tautanBerikutnya(hasil.berikutnya)}>Halaman berikutnya</Link>
            </Button>
          )}
        </div>
      )}
    </>
  );
}
