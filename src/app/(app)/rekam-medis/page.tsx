import { CalendarCheck2, CheckCircle2, ChevronRight, FilePen, FilePlus2, FileText, SearchX } from "lucide-react";
import Link from "next/link";
import { StatusPemeriksaanBadge } from "@/components/rekam-medis/status-badge";
import { FilterBar } from "@/components/shell/filter-bar";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { KepalaTabel, SelPasien, SelTanggal } from "@/components/ui/identitas";
import { BarisRingkasan } from "@/components/ui/ringkasan";
import { seriPemeriksaan } from "@/server/statistik";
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
  const awalHari = new Date();
  awalHari.setHours(0, 0, 0, 0);
  const [hasil, total, profil, draf, final, hariIni, seriSemua, seriFinal] = await Promise.all([
    cariPemeriksaan({ q, status, periode, cursor }),
    db.pemeriksaan.count(),
    profilPraktik(),
    db.pemeriksaan.count({ where: { status: "DRAF" } }),
    db.pemeriksaan.count({ where: { status: "FINAL" } }),
    db.pemeriksaan.count({ where: { waktuKunjungan: { gte: awalHari } } }),
    seriPemeriksaan(),
    seriPemeriksaan("FINAL"),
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
      <BarisRingkasan
        item={[
          {
            label: "Total pemeriksaan",
            nilai: total,
            keterangan: "Semua kunjungan tercatat",
            ikon: FileText,
            nada: "aqua",
            seri: { data: seriSemua, jenis: "garis", label: "Pemeriksaan 14 hari" },
          },
          {
            label: "Hari ini",
            nilai: hariIni,
            keterangan: "Kunjungan sejak pukul 00.00",
            ikon: CalendarCheck2,
            nada: "teal",
            bagian: { nilai: hariIni, total, label: "Dari semua pemeriksaan" },
          },
          {
            label: "Draf",
            nilai: draf,
            keterangan: "Belum difinalisasi",
            ikon: FilePen,
            nada: "amber",
            bagian: { nilai: draf, total, label: "Dari semua pemeriksaan" },
          },
          {
            label: "Final",
            nilai: final,
            keterangan: "Sudah disahkan",
            ikon: CheckCircle2,
            nada: "mint",
            seri: { data: seriFinal, jenis: "batang", label: "Final 14 hari" },
          },
        ]}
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
            description="Mulai pemeriksaan dari pasien yang sudah terdaftar. Draf tersimpan otomatis selama pengisian."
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
          <>
            <KepalaTabel
              ikon={FileText}
              judul="Daftar pemeriksaan"
              jumlah={`${hasil.data.length}${hasil.berikutnya ? "+" : ""} ditampilkan`}
              nada="aqua"
            />
            <Table>
              <TableCaption>Daftar pemeriksaan</TableCaption>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Pasien</TableHead>
                  <TableHead className="w-40">Tanggal kunjungan</TableHead>
                  <TableHead>Diagnosis utama</TableHead>
                  <TableHead className="w-44">Status</TableHead>
                  <TableHead className="w-32 text-right">
                    <span className="sr-only">Aksi</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {hasil.data.map((p) => {
                  const dx = p.versiAktif?.diagnosis[0];
                  return (
                    <TableRow key={p.id}>
                      <TableCell>
                        <SelPasien
                          id={p.pasien.id}
                          nama={p.pasien.nama}
                          nomorRm={p.pasien.nomorRm}
                          href={`/pasien/${p.pasien.id}`}
                          keterangan={`kunjungan ke-${p.nomorKunjungan}`}
                        />
                      </TableCell>
                      <TableCell>
                        <SelTanggal
                          tanggal={formatTanggal(p.waktuKunjungan, zona, "pendek")}
                          jam={formatJam(p.waktuKunjungan, zona)}
                        />
                      </TableCell>
                      <TableCell className="max-w-80" title={dx ? `${dx.icdKode} ${dx.icdNama}` : undefined}>
                        {dx ? (
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="shrink-0 rounded-[6px] bg-tile-aqua px-1.5 py-0.5 font-mono text-caption text-tile-aqua-text">
                              {dx.icdKode}
                            </span>
                            <span className="truncate">{dx.icdNama}</span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Belum diisi</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <StatusPemeriksaanBadge status={p.status} koreksi={p.versi.length > 0} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant={p.status === "DRAF" ? "primary" : "outline"} size="sm">
                          <Link href={`/rekam-medis/${p.id}`}>
                            {p.status === "DRAF" ? "Lanjutkan" : "Lihat"} <ChevronRight />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </>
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
