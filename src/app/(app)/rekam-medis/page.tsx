import { FilePlus2, FileText, SearchX } from "lucide-react";
import Link from "next/link";
import { StatusPemeriksaanBadge } from "@/components/rekam-medis/status-badge";
import { FilterBar } from "@/components/shell/filter-bar";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PERIODE, STATUS_PEMERIKSAAN, type Periode, type StatusPemeriksaan } from "@/lib/schemas/pemeriksaan";
import { formatJam, formatTanggal, ZONA_DEFAULT } from "@/lib/time";
import { db } from "@/server/db";
import { cariPemeriksaan } from "@/server/pemeriksaan/service";
import { profilPraktik } from "@/server/profil";

export const dynamic = "force-dynamic";

type Params = Promise<{ q?: string; status?: string; periode?: string; setelah?: string }>;

export default async function RekamMedisPage({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 100);
  const status = (sp.status && sp.status in STATUS_PEMERIKSAAN ? sp.status : "semua") as StatusPemeriksaan | "semua";
  const periode = (sp.periode && sp.periode in PERIODE ? sp.periode : "semua") as Periode;
  const cursor = sp.setelah && /^[0-9a-f-]{36}$/i.test(sp.setelah) ? sp.setelah : null;
  const [hasil, total, profil] = await Promise.all([
    cariPemeriksaan({ q, status, periode, cursor }),
    db.pemeriksaan.count(),
    profilPraktik(),
  ]);
  const zona = profil?.zonaWaktu ?? ZONA_DEFAULT;
  const parameter = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (status !== "semua") p.set("status", status);
    if (periode !== "semua") p.set("periode", periode);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    return p.size ? `?${p}` : "";
  };

  return (
    <>
      <PageHeader
        title="Rekam Medis"
        description="Pemeriksaan pasien, draf, dan catatan yang sudah difinalisasi."
        actions={
          <Button asChild variant="primary">
            <Link href="/rekam-medis/baru">
              <FilePlus2 /> Pemeriksaan baru
            </Link>
          </Button>
        }
      />
      <FilterBar
        q={q}
        labelCari="Cari pemeriksaan"
        placeholder="Cari nama pasien atau nomor RM"
        pilihan={[
          {
            param: "status",
            label: "Status pemeriksaan",
            nilai: status,
            bawaan: "semua",
            opsi: [
              { value: "semua", label: "Semua status" },
              ...Object.entries(STATUS_PEMERIKSAAN).map(([value, label]) => ({ value, label })),
            ],
            lebar: "w-40",
          },
          {
            param: "periode",
            label: "Periode",
            nilai: periode,
            bawaan: "semua",
            opsi: Object.entries(PERIODE).map(([value, label]) => ({ value, label })),
            lebar: "w-48",
          },
        ]}
      />
      <div className="rounded-panel border border-border bg-surface">
        {total === 0 ? (
          <EmptyState
            icon={FileText}
            title="Belum ada pemeriksaan"
            description="Pemeriksaan yang dibuat akan muncul di sini."
            action={
              <Button asChild variant="primary">
                <Link href="/rekam-medis/baru">
                  <FilePlus2 /> Pemeriksaan baru
                </Link>
              </Button>
            }
          />
        ) : hasil.data.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="Tidak ada pemeriksaan yang cocok"
            description="Ubah kata kunci atau filter untuk melihat pemeriksaan lain."
          />
        ) : (
          <Table>
            <TableCaption>Daftar pemeriksaan</TableCaption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-48">Tanggal kunjungan</TableHead>
                <TableHead>Pasien</TableHead>
                <TableHead className="w-36">No. RM</TableHead>
                <TableHead>Diagnosis utama</TableHead>
                <TableHead className="w-28">Status</TableHead>
                <TableHead className="w-28 text-right">
                  <span className="sr-only">Aksi</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {hasil.data.map((p) => {
                const dx = p.versiAktif?.diagnosis[0];
                return (
                  <TableRow key={p.id}>
                    <TableCell className="tabular">
                      {formatTanggal(p.waktuKunjungan, zona, "pendek")}
                      <span className="text-muted-foreground"> · {formatJam(p.waktuKunjungan, zona)}</span>
                    </TableCell>
                    <TableCell>
                      <Link href={`/pasien/${p.pasien.id}`} className="hover:text-primary-text hover:underline">
                        {p.pasien.nama}
                      </Link>
                      <span className="text-caption text-muted-foreground"> · kunjungan ke-{p.nomorKunjungan}</span>
                    </TableCell>
                    <TableCell className="font-mono tabular">{p.pasien.nomorRm}</TableCell>
                    <TableCell className="max-w-72 truncate" title={dx ? `${dx.icdKode} ${dx.icdNama}` : undefined}>
                      {dx ? (
                        <>
                          <span className="font-mono">{dx.icdKode}</span> {dx.icdNama}
                        </>
                      ) : (
                        <span className="text-muted-foreground">Belum diisi</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusPemeriksaanBadge status={p.status} koreksi={p.versi.length > 0} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant={p.status === "DRAF" ? "outline" : "ghost"} size="sm">
                        <Link href={`/rekam-medis/${p.id}`}>{p.status === "DRAF" ? "Lanjutkan" : "Lihat"}</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
      {(cursor || hasil.berikutnya) && (
        <div className="flex items-center justify-between pt-4 text-body">
          {cursor ? (
            <Link href={`/rekam-medis${parameter({})}`} className="text-primary-text hover:underline">
              Kembali ke awal daftar
            </Link>
          ) : (
            <span />
          )}
          {hasil.berikutnya && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/rekam-medis${parameter({ setelah: hasil.berikutnya })}`}>Halaman berikutnya</Link>
            </Button>
          )}
        </div>
      )}
    </>
  );
}
