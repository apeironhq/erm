import { ScrollText } from "lucide-react";
import Link from "next/link";
import { VerifikasiAudit } from "@/components/backup/verifikasi-audit";
import { FilterBar } from "@/components/shell/filter-bar";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { labelAudit, ringkasAudit } from "@/lib/audit-label";
import { PERIODE, PERIODE_PRESET, type Periode } from "@/lib/periode";
import { formatJam, formatTanggal, isZonaPraktik, ZONA_DEFAULT } from "@/lib/time";
import { daftarAudit, KATEGORI_AUDIT, type KategoriAudit } from "@/server/audit-daftar";
import { profilPraktik } from "@/server/profil";

export const dynamic = "force-dynamic";

type Params = Promise<{ kategori?: string; periode?: string; sebelum?: string }>;

export default async function AuditPage({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const kategori = (sp.kategori && sp.kategori in KATEGORI_AUDIT ? sp.kategori : "semua") as KategoriAudit;
  const periode = (PERIODE_PRESET as string[]).includes(sp.periode ?? "") ? (sp.periode as Periode) : "minggu";
  const sebelum = sp.sebelum && /^[0-9]{1,18}$/.test(sp.sebelum) ? BigInt(sp.sebelum) : null;
  const [hasil, profil] = await Promise.all([daftarAudit({ kategori, periode, sebelum }), profilPraktik()]);
  const zona = isZonaPraktik(profil?.zonaWaktu) ? profil.zonaWaktu : ZONA_DEFAULT;
  const parameter = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    if (kategori !== "semua") p.set("kategori", kategori);
    if (periode !== "minggu") p.set("periode", periode);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    return p.size ? `?${p}` : "";
  };

  return (
    <>
      <nav aria-label="Lokasi" className="mb-2 text-caption text-muted-foreground">
        <Link href="/pengaturan?bagian=audit" className="hover:text-foreground hover:underline">
          Pengaturan
        </Link>{" "}
        / Audit
      </nav>
      <PageHeader
        title="Catatan audit"
        description="Aktivitas penting dicatat berurutan dan tidak dapat diubah dari aplikasi. Isi klinis lengkap tidak disimpan di sini."
      />
      <div className="mb-5">
        <VerifikasiAudit />
      </div>
      <FilterBar
        q=""
        labelCari="Filter audit"
        placeholder=""
        sembunyikanCari
        pilihan={[
          {
            param: "kategori",
            label: "Kategori",
            nilai: kategori,
            bawaan: "semua",
            opsi: Object.entries(KATEGORI_AUDIT).map(([value, v]) => ({ value, label: v.label })),
            lebar: "w-52",
          },
          {
            param: "periode",
            label: "Periode",
            nilai: periode,
            bawaan: "minggu",
            opsi: PERIODE_PRESET.map((value) => ({ value, label: PERIODE[value] })),
            lebar: "w-48",
          },
        ]}
      />
      <div className="rounded-panel border border-border bg-surface">
        {hasil.data.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title="Tidak ada catatan"
            description="Ubah kategori atau periode untuk melihat aktivitas lain."
          />
        ) : (
          <Table>
            <TableCaption>Catatan audit</TableCaption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-20">No.</TableHead>
                <TableHead className="w-44">Waktu</TableHead>
                <TableHead>Aktivitas</TableHead>
                <TableHead>Rincian</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {hasil.data.map((r) => (
                <TableRow key={r.seq} data-audit={r.aksi}>
                  <TableCell className="tabular text-muted-foreground">{r.seq}</TableCell>
                  <TableCell className="tabular">
                    {formatTanggal(r.waktu, zona, "pendek")}
                    <span className="text-muted-foreground"> · {formatJam(r.waktu, zona)}</span>
                  </TableCell>
                  <TableCell>
                    {labelAudit(r.aksi)}
                    <span className="block font-mono text-caption text-muted-foreground">{r.aksi}</span>
                  </TableCell>
                  <TableCell
                    className="max-w-96 truncate text-caption text-muted-foreground"
                    title={ringkasAudit(r.ringkasan)}
                  >
                    {ringkasAudit(r.ringkasan) || "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      {(sebelum !== null || hasil.berikutnya) && (
        <div className="flex items-center justify-between pt-4 text-body">
          {sebelum !== null ? (
            <Link href={`/pengaturan/audit${parameter({})}`} className="text-primary-text hover:underline">
              Kembali ke catatan terbaru
            </Link>
          ) : (
            <span />
          )}
          {hasil.berikutnya && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/pengaturan/audit${parameter({ sebelum: hasil.berikutnya })}`}>Catatan lebih lama</Link>
            </Button>
          )}
        </div>
      )}
    </>
  );
}
