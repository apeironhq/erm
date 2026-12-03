import { ChevronRight, History, SearchX } from "lucide-react";
import Link from "next/link";
import { StatusPemeriksaanBadge } from "@/components/rekam-medis/status-badge";
import { PenandaVersi, ringkasTindakan, tautanKunjungan } from "@/components/riwayat/label";
import { TombolEkspor } from "@/components/ekspor/dialog-ekspor";
import { BilahPilihan, KotakPilih, KotakPilihSemua, PilihanBaris } from "@/components/ekspor/pilihan-baris";
import { FilterBar } from "@/components/shell/filter-bar";
import { DATA_RIWAYAT } from "@/lib/ekspor";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { KepalaTabel, SelPasien, SelTanggal } from "@/components/ui/identitas";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { bacaPeriode, labelPeriode, parameterPeriode, PERIODE } from "@/lib/periode";
import { formatJam, formatTanggal, isZonaPraktik, tanggalKey, ZONA_DEFAULT } from "@/lib/time";
import { db } from "@/server/db";
import { profilPraktik } from "@/server/profil";
import { daftarRiwayat, type StatusRiwayat } from "@/server/riwayat";

export const dynamic = "force-dynamic";

/** Huruf pertama kecil tanpa mengubah nama bulan, mis. "bulan lalu (1 Nov 2026 – 30 Nov 2026)". */
const awalKecil = (s: string) => (/^\d/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

const STATUS: Record<string, string> = { histori: "Final dan batal", FINAL: "Final", BATAL: "Batal" };

type Params = Promise<{
  q?: string;
  status?: string;
  periode?: string;
  dari?: string;
  sampai?: string;
  setelah?: string;
}>;

export default async function RiwayatPage({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 100);
  const status = (sp.status && sp.status in STATUS ? sp.status : "histori") as StatusRiwayat;
  const fp = bacaPeriode(sp);
  const cursor = sp.setelah && /^[0-9a-f-]{36}$/i.test(sp.setelah) ? sp.setelah : null;
  const [hasil, total, profil] = await Promise.all([
    daftarRiwayat({ q, status, ...fp, cursor }),
    db.pemeriksaan.count({ where: { status: { in: ["FINAL", "BATAL"] } } }),
    profilPraktik(),
  ]);
  const zona = isZonaPraktik(profil?.zonaWaktu) ? profil.zonaWaktu : ZONA_DEFAULT;
  const parameter = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (status !== "histori") p.set("status", status);
    for (const [k, v] of Object.entries(parameterPeriode(fp))) p.set(k, v);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    return p.size ? `?${p}` : "";
  };

  return (
    <>
      <PageHeader
        title="Riwayat Pemeriksaan"
        description="Kunjungan yang sudah difinalisasi atau dibatalkan. Draf yang masih berjalan ada di Rekam Medis."
        actions={
          <TombolEkspor
            pilihanData={DATA_RIWAYAT}
            filter={{ q, status, ...fp }}
            keterangan={`Mengikuti filter daftar: ${STATUS[status].toLowerCase()}, ${awalKecil(labelPeriode(fp, tanggalKey(new Date(), zona)))}${q ? `, pencarian “${q}”` : ""}. Draf tidak ikut diekspor.`}
          />
        }
      />
      <FilterBar
        q={q}
        labelCari="Cari riwayat"
        placeholder="Cari nama pasien atau nomor RM"
        pilihan={[
          {
            param: "status",
            label: "Status",
            nilai: status,
            bawaan: "histori",
            opsi: Object.entries(STATUS).map(([value, label]) => ({ value, label })),
            lebar: "w-44",
          },
          {
            param: "periode",
            label: "Periode",
            nilai: fp.periode,
            bawaan: "semua",
            opsi: Object.entries(PERIODE).map(([value, label]) => ({ value, label })),
            lebar: "w-48",
            rentang: fp,
          },
        ]}
      />
      <div className="rounded-panel border border-border bg-surface">
        {total === 0 ? (
          <EmptyState
            icon={History}
            title="Belum ada riwayat pemeriksaan"
            description="Pemeriksaan yang sudah difinalisasi atau dibatalkan akan muncul di sini."
          />
        ) : hasil.data.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="Tidak ada riwayat yang cocok"
            description="Ubah kata kunci atau filter untuk melihat kunjungan lain."
          />
        ) : (
          <>
            <PilihanBaris kunci={`${q}|${status}|${fp.periode}|${fp.dari}|${fp.sampai}`}>
              <KepalaTabel
                ikon={History}
                judul="Riwayat kunjungan"
                jumlah={`${hasil.data.length}${hasil.berikutnya ? "+" : ""} ditampilkan`}
                nada="mint"
              />
              <BilahPilihan pilihanData={DATA_RIWAYAT} satuan="kunjungan" />
              <Table>
                <TableCaption>Riwayat pemeriksaan</TableCaption>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-12 pr-0">
                      <KotakPilihSemua ids={hasil.data.map((r) => r.id)} />
                    </TableHead>
                    <TableHead>Pasien</TableHead>
                    <TableHead className="w-36">Tanggal kunjungan</TableHead>
                    <TableHead>Diagnosis utama</TableHead>
                    <TableHead>Tindakan</TableHead>
                    <TableHead className="w-48">Status</TableHead>
                    <TableHead className="w-28 text-right">
                      <span className="sr-only">Aksi</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {hasil.data.map((r) => (
                    <TableRow
                      key={r.id}
                      data-riwayat={r.id}
                      className="has-[[data-pilih-baris]:checked]:bg-surface-selected"
                    >
                      <TableCell className="pr-0">
                        <KotakPilih id={r.id} label={`${r.pasien.nama}, kunjungan ke-${r.nomorKunjungan}`} />
                      </TableCell>
                      <TableCell>
                        <SelPasien
                          id={r.pasien.id}
                          nama={r.pasien.nama}
                          nomorRm={r.pasien.nomorRm}
                          href={`/pasien/${r.pasien.id}`}
                          keterangan={`kunjungan ke-${r.nomorKunjungan}`}
                        />
                      </TableCell>
                      <TableCell>
                        <SelTanggal
                          tanggal={formatTanggal(r.waktuKunjungan, zona, "pendek")}
                          jam={formatJam(r.waktuKunjungan, zona)}
                        />
                      </TableCell>
                      <TableCell className="max-w-72">
                        {r.diagnosisUtama ? (
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="shrink-0 rounded-[6px] bg-tile-aqua px-1.5 py-0.5 font-mono text-caption text-tile-aqua-text">
                              {r.diagnosisUtama.icdKode}
                            </span>
                            <span className="truncate">{r.diagnosisUtama.icdNama}</span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="max-w-56 truncate">
                        {ringkasTindakan(r.tindakan) ?? <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          <StatusPemeriksaanBadge status={r.status} koreksi={r.koreksiDraf} />
                          <PenandaVersi r={r} />
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="outline" size="sm">
                          <Link href={tautanKunjungan(r)}>
                            Lihat <ChevronRight />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </PilihanBaris>
          </>
        )}
      </div>
      {(cursor || hasil.berikutnya) && (
        <div className="flex items-center justify-between pt-4 text-body">
          {cursor ? (
            <Link href={`/riwayat${parameter({})}`} className="text-primary-text hover:underline">
              Kembali ke awal daftar
            </Link>
          ) : (
            <span />
          )}
          {hasil.berikutnya && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/riwayat${parameter({ setelah: hasil.berikutnya })}`}>Halaman berikutnya</Link>
            </Button>
          )}
        </div>
      )}
    </>
  );
}
