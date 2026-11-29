import { CalendarClock, FilePlus2, FileText, Search, UserPlus } from "lucide-react";
import Link from "next/link";
import { TrenPemeriksaan } from "@/components/dashboard/tren";
import { StatusPemeriksaanBadge } from "@/components/rekam-medis/status-badge";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatAngka, formatRupiah } from "@/lib/format";
import { formatHariTanggal, formatJam, formatTanggal, formatTanggalIso } from "@/lib/time";
import { HARI_KONTROL, HARI_TREN, ringkasanDashboard } from "@/server/dashboard";
import { profilPraktik } from "@/server/profil";

export const dynamic = "force-dynamic";

function Kpi({ label, nilai, detail, id }: { label: string; nilai: string; detail?: string; id: string }) {
  return (
    <div className="flex flex-col gap-1 px-5 py-4" data-kpi={id}>
      <dt className="text-caption font-medium text-muted-foreground">{label}</dt>
      <dd className="text-kpi font-semibold tabular" data-nilai>
        {nilai}
      </dd>
      {detail && <dd className="text-caption text-muted-foreground">{detail}</dd>}
    </div>
  );
}

export default async function DashboardPage() {
  const [r, profil] = await Promise.all([ringkasanDashboard(), profilPraktik()]);
  const drafPertama = r.draf > 0 ? r.terbaru.find((t) => t.status === "DRAF") : undefined;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={
          <>
            {formatHariTanggal(new Date(), r.zona)}
            {profil && <span className="text-muted-foreground"> · {profil.namaDokter}</span>}
          </>
        }
      />
      <section aria-label="Ringkasan" className="mb-5 rounded-panel border border-border bg-surface">
        <dl className="grid grid-cols-2 divide-border max-lg:[&>*:nth-child(-n+2)]:border-b lg:grid-cols-4 lg:divide-x">
          <Kpi id="pasien" label="Total pasien aktif" nilai={formatAngka(r.totalPasien)} />
          <Kpi id="hari-ini" label="Pemeriksaan hari ini" nilai={formatAngka(r.pemeriksaanHariIni)} />
          <Kpi id="draf" label="Draf belum final" nilai={formatAngka(r.draf)} />
          <Kpi
            id="pembayaran"
            label="Pembayaran hari ini"
            nilai={formatRupiah(r.pembayaranHariIni)}
            detail={`${r.jumlahPembayaranHariIni} catatan · berdasarkan tanggal bayar`}
          />
        </dl>
      </section>

      <section aria-label="Akses cepat" className="mb-6 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-body text-muted-foreground">Akses cepat:</span>
        <Button asChild variant="primary" size="sm">
          <Link href="/pasien/baru">
            <UserPlus /> Pasien baru
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href="/rekam-medis/baru">
            <FilePlus2 /> Pemeriksaan baru
          </Link>
        </Button>
        {r.draf > 0 && (
          <Button asChild variant="outline" size="sm">
            <Link href={drafPertama && r.draf === 1 ? `/rekam-medis/${drafPertama.id}` : "/rekam-medis?status=DRAF"}>
              <FileText /> Lanjutkan draf
            </Link>
          </Button>
        )}
        <Button asChild variant="outline" size="sm">
          <Link href="/pasien?cari=1">
            <Search /> Cari pasien
          </Link>
        </Button>
      </section>

      <div className="mb-6 grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="judul-tren" className="rounded-panel border border-border bg-surface p-5">
          <h2 id="judul-tren" className="mb-3 text-panel font-semibold">
            Pemeriksaan {HARI_TREN} hari terakhir
          </h2>
          <TrenPemeriksaan data={r.tren} />
        </section>
        <section aria-labelledby="judul-kontrol" className="rounded-panel border border-border bg-surface p-5">
          <h2 id="judul-kontrol" className="mb-3 text-panel font-semibold">
            Kontrol {HARI_KONTROL} hari ke depan
          </h2>
          {r.kontrol.length === 0 ? (
            <p className="py-8 text-center text-body text-muted-foreground">Belum ada tanggal kontrol yang tercatat.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border" data-kontrol>
              {r.kontrol.map((k) => (
                <li key={k.pemeriksaanId} className="flex items-start gap-3 py-2.5 text-body">
                  <CalendarClock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/pasien/${k.pasien.id}`}
                      className="font-medium hover:text-primary-text hover:underline"
                    >
                      {k.pasien.nama}
                    </Link>
                    <span className="font-mono text-caption text-muted-foreground"> {k.pasien.nomorRm}</span>
                    {k.instruksi && <p className="truncate text-caption text-muted-foreground">{k.instruksi}</p>}
                  </div>
                  <span className="shrink-0 tabular">
                    {k.tanggal === r.hari ? "Hari ini" : formatTanggalIso(k.tanggal, "pendek")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="judul-terbaru" className="rounded-panel border border-border bg-surface">
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <h2 id="judul-terbaru" className="text-panel font-semibold">
            Pemeriksaan terbaru
          </h2>
          <Button asChild variant="ghost" size="sm">
            <Link href="/riwayat">Lihat riwayat</Link>
          </Button>
        </div>
        {r.terbaru.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Belum ada pemeriksaan"
            description="Mulai dengan mendaftarkan pasien atau membuat pemeriksaan baru."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-36">No. RM</TableHead>
                <TableHead>Nama pasien</TableHead>
                <TableHead className="w-48">Tanggal</TableHead>
                <TableHead className="w-44">Status</TableHead>
                <TableHead className="w-28 text-right">
                  <span className="sr-only">Aksi</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.terbaru.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-mono tabular">{t.pasien.nomorRm}</TableCell>
                  <TableCell>{t.pasien.nama}</TableCell>
                  <TableCell className="tabular">
                    {formatTanggal(t.waktuKunjungan, r.zona, "pendek")}
                    <span className="text-muted-foreground"> · {formatJam(t.waktuKunjungan, r.zona)}</span>
                  </TableCell>
                  <TableCell>
                    <StatusPemeriksaanBadge status={t.status} koreksi={t.koreksiDraf} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant={t.status === "DRAF" ? "outline" : "ghost"} size="sm">
                      <Link href={t.status === "DRAF" ? `/rekam-medis/${t.id}` : `/riwayat/${t.id}`}>
                        {t.status === "DRAF" ? "Lanjutkan" : "Lihat"}
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </>
  );
}
