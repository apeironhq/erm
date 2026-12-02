import {
  Activity,
  Box,
  CalendarCheck2,
  CalendarClock,
  FileClock,
  FilePlus2,
  FileText,
  History,
  Receipt,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AngkaBerjalan } from "@/components/dashboard/angka-berjalan";
import { KartuKesiapan } from "@/components/dashboard/kesiapan";
import { KartuModelGigi } from "@/components/dashboard/kartu-model-gigi";
import { TrenPemeriksaan } from "@/components/dashboard/tren";
import { KELAS_NADA, SelPasien, SelTanggal } from "@/components/ui/identitas";
import { KartuStat } from "@/components/ui/ringkasan";
import { seriPasienBaru } from "@/server/statistik";
import { StatusPemeriksaanBadge } from "@/components/rekam-medis/status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { formatRupiah, inisial } from "@/lib/format";
import { addHari, formatHariTanggal, formatJam, formatTanggal, formatTanggalIso, pecahZona } from "@/lib/time";
import { HARI_KONTROL, HARI_TREN, ringkasanDashboard } from "@/server/dashboard";
import { kesiapanInstalasi } from "@/server/kesiapan";
import { profilPraktik } from "@/server/profil";

export const dynamic = "force-dynamic";

const NADA_TILE = {
  teal: "bg-primary-fill text-primary-on",
  aqua: "bg-tile-aqua text-tile-aqua-text",
  mint: "bg-tile-mint text-tile-mint-text",
} as const;

function StatMini({
  label,
  nilai,
  id,
  icon: Icon,
  nada,
}: {
  label: string;
  nilai: ReactNode;
  id?: string;
  icon: LucideIcon;
  nada: keyof typeof NADA_TILE;
}) {
  return (
    <div className={cn("angkat flex flex-col gap-2 rounded-[16px] p-3", NADA_TILE[nada])} data-kpi={id}>
      <dt className="flex items-center gap-1.5 text-caption font-semibold">
        <Icon aria-hidden className="size-3.5" strokeWidth={2.2} />
        <span className="truncate">{label}</span>
      </dt>
      <dd className="text-[26px] leading-8 font-semibold tracking-[-0.02em] tabular">{nilai}</dd>
    </div>
  );
}

function sapaan(jam: number) {
  if (jam >= 4 && jam < 11) return "Selamat pagi";
  if (jam >= 11 && jam < 15) return "Selamat siang";
  if (jam >= 15 && jam < 18) return "Selamat sore";
  return "Selamat malam";
}

const HARI_SINGKAT = new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" });

export default async function DashboardPage() {
  const [r, profil, seriBaru, kesiapan] = await Promise.all([
    ringkasanDashboard(),
    profilPraktik(),
    seriPasienBaru(),
    kesiapanInstalasi(),
  ]);
  const drafPertama = r.draf > 0 ? r.terbaru.find((t) => t.status === "DRAF") : undefined;
  const jam = Number(pecahZona(new Date(), r.zona).jam.slice(0, 2));
  const totalTren = r.tren.reduce((n, d) => n + d.jumlah, 0);
  const hariKontrol = new Set(r.kontrol.map((k) => k.tanggal));
  const pekan = Array.from({ length: 7 }, (_, i) => addHari(r.hari, i));

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-6">
        <div className="min-w-0">
          <h1 className="text-[32px] leading-10 font-semibold tracking-[-0.03em]">Dashboard</h1>
          <p className="mt-1 text-body text-muted-foreground">
            {sapaan(jam)}
            {profil ? `, ${profil.namaDokter}` : ""} · {formatHariTanggal(new Date(), r.zona)}
          </p>
        </div>
        <div role="group" aria-label="Akses cepat" className="flex flex-wrap gap-2">
          {r.draf > 0 && (
            <Button asChild variant="outline" pill>
              <Link href={drafPertama && r.draf === 1 ? `/rekam-medis/${drafPertama.id}` : "/rekam-medis?status=DRAF"}>
                <FileText /> Lanjutkan draf
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" pill>
            <Link href="/pasien/baru">
              <UserPlus /> Pasien baru
            </Link>
          </Button>
          <Button asChild variant="primary" pill>
            <Link href="/rekam-medis/baru">
              <FilePlus2 /> Pemeriksaan baru
            </Link>
          </Button>
        </div>
      </div>

      <KartuKesiapan item={kesiapan} />

      <section aria-label="Ringkasan" className="mb-5">
        <dl className="bertahap grid gap-4 sm:grid-cols-3">
          <KartuStat
            id="pasien"
            nada="teal"
            ikon={Users}
            label="Pasien aktif"
            nilai={<AngkaBerjalan nilai={Number(r.totalPasien)} />}
            keterangan="Terdaftar dan dapat diperiksa"
            tren={{ teks: `+${r.pasienBaru30} / 30 hari`, arah: r.pasienBaru30 > 0 ? "naik" : "tetap" }}
            seri={{ data: seriBaru, jenis: "garis", label: "Pendaftaran 14 hari" }}
          />
          <KartuStat
            id="draf"
            nada="amber"
            ikon={FileClock}
            label="Draf belum final"
            nilai={<AngkaBerjalan nilai={Number(r.draf)} />}
            keterangan="Perlu difinalisasi"
            seri={{ data: r.tren.map((t) => t.jumlah), jenis: "batang", label: "Pemeriksaan 14 hari" }}
          />
          <KartuStat
            id="pembayaran"
            nada="mint"
            ikon={Wallet}
            label="Pembayaran"
            nilai={<AngkaBerjalan nilai={Number(r.pembayaranHariIni)} rupiah />}
            keterangan={`Hari ini · ${r.jumlahPembayaranHariIni} catatan`}
            tren={
              r.pembayaranKemarin === 0
                ? { teks: "vs kemarin", arah: r.pembayaranHariIni > 0 ? "naik" : "tetap" }
                : {
                    teks: `${Math.round(((r.pembayaranHariIni - r.pembayaranKemarin) / r.pembayaranKemarin) * 100)}% vs kemarin`,
                    arah:
                      r.pembayaranHariIni > r.pembayaranKemarin
                        ? "naik"
                        : r.pembayaranHariIni < r.pembayaranKemarin
                          ? "turun"
                          : "tetap",
                  }
            }
            metrik={[
              { ikon: Receipt, label: "Catatan", nilai: String(r.jumlahPembayaranHariIni) },
              { ikon: History, label: "Kemarin", nilai: formatRupiah(r.pembayaranKemarin) },
            ]}
          />
        </dl>
      </section>

      <div className="bertahap mb-5 grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(380px,1fr)]">
        <section
          aria-labelledby="judul-model"
          className="glass glass-edge flex min-h-[560px] min-w-0 flex-col rounded-panel border-[1.5px] p-6 xl:min-h-[calc(100dvh-330px)]"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="judul-model" className="flex items-center gap-3 text-section font-semibold tracking-[-0.01em]">
              <span className={cn("flex size-9 items-center justify-center rounded-[10px]", KELAS_NADA["aqua"])}>
                <Box aria-hidden className="size-[18px]" strokeWidth={1.8} />
              </span>
              Model gigi 3D
            </h2>
            <span className="text-caption text-muted-foreground">Ilustrasi generik · bukan data pasien</span>
          </div>
          <KartuModelGigi />
        </section>

        <div className="flex min-w-0 flex-col gap-5">
          <section
            aria-labelledby="judul-aktivitas"
            className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-6"
          >
            <div className="flex items-center justify-between">
              <h2
                id="judul-aktivitas"
                className="flex items-center gap-3 text-section font-semibold tracking-[-0.01em]"
              >
                <span className={cn("flex size-9 items-center justify-center rounded-[10px]", KELAS_NADA["teal"])}>
                  <Activity aria-hidden className="size-[18px]" strokeWidth={1.8} />
                </span>
                Aktivitas klinis
              </h2>
              {profil && <span className="truncate pl-3 text-caption text-muted-foreground">{profil.namaPraktik}</span>}
            </div>
            <dl className="grid grid-cols-3 gap-2.5">
              <StatMini
                id="hari-ini"
                nada="teal"
                icon={CalendarCheck2}
                label="Hari ini"
                nilai={<AngkaBerjalan nilai={Number(r.pemeriksaanHariIni)} />}
              />
              <StatMini
                nada="aqua"
                icon={FileText}
                label={`${HARI_TREN} hari`}
                nilai={<AngkaBerjalan nilai={Number(totalTren)} />}
              />
              <StatMini
                nada="mint"
                icon={CalendarClock}
                label="Kontrol"
                nilai={<AngkaBerjalan nilai={Number(r.kontrol.length)} />}
              />
            </dl>
            <div className="rounded-[16px] bg-surface p-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-panel font-semibold">
                  <Activity aria-hidden className="size-[18px] text-primary-text" /> Pemeriksaan per hari
                </h3>
                <span className="text-caption text-muted-foreground">{HARI_TREN} hari terakhir</span>
              </div>
              <TrenPemeriksaan data={r.tren} />
            </div>
          </section>

          <section aria-labelledby="judul-kontrol" className="rounded-panel border border-border bg-surface p-6">
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 id="judul-kontrol" className="flex items-center gap-3 text-section font-semibold tracking-[-0.01em]">
                <span className={cn("flex size-9 items-center justify-center rounded-[10px]", KELAS_NADA["mint"])}>
                  <CalendarClock aria-hidden className="size-[18px]" strokeWidth={1.8} />
                </span>
                Jadwal kontrol
              </h2>
              <span className="text-body text-muted-foreground">{HARI_KONTROL} hari ke depan</span>
            </div>
            <ol aria-label="Tujuh hari ke depan" className="mb-5 grid grid-cols-7 gap-2">
              {pekan.map((h, i) => {
                const ada = hariKontrol.has(h);
                return (
                  <li
                    key={h}
                    className={cn(
                      "flex flex-col items-center gap-1.5 rounded-[14px] border bg-surface py-2.5",
                      i === 0 ? "border-primary border-2 bg-surface" : "border-transparent",
                    )}
                  >
                    <span className="text-caption text-muted-foreground">
                      {HARI_SINGKAT.format(new Date(`${h}T00:00:00Z`))}
                    </span>
                    <span
                      className={cn(
                        "flex size-8 items-center justify-center rounded-full text-body font-semibold tabular",
                        i === 0 && "bg-primary-fill text-primary-on",
                      )}
                    >
                      {Number(h.slice(8, 10))}
                    </span>
                    <span
                      aria-label={ada ? "Ada kontrol" : undefined}
                      className={cn("size-1.5 rounded-full", ada ? "bg-primary" : "bg-transparent")}
                    />
                  </li>
                );
              })}
            </ol>
            {r.kontrol.length === 0 ? (
              <p className="rounded-[14px] border border-dashed border-border py-6 text-center text-body text-muted-foreground">
                Belum ada tanggal kontrol yang tercatat.
              </p>
            ) : (
              <ul className="grid gap-3" data-kontrol>
                {r.kontrol.slice(0, 4).map((k) => (
                  <li key={k.pemeriksaanId} className="flex gap-3 rounded-[16px] bg-surface p-3">
                    <span className="flex size-14 shrink-0 items-center justify-center rounded-[12px] bg-surface-selected text-panel font-semibold text-primary-text">
                      {inisial(k.pasien.nama)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/pasien/${k.pasien.id}`}
                        className="block truncate text-body font-medium hover:text-primary-text hover:underline"
                      >
                        {k.pasien.nama}
                      </Link>
                      <p className="truncate text-caption text-muted-foreground">
                        <span className="font-mono">{k.pasien.nomorRm}</span>
                        {k.instruksi ? ` · ${k.instruksi}` : ""}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-caption text-muted-foreground">
                        <CalendarClock aria-hidden className="size-3.5" />
                        Kontrol {k.tanggal === r.hari ? "hari ini" : formatTanggalIso(k.tanggal, "pendek")}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <section
        aria-labelledby="judul-terbaru"
        className="muncul rounded-panel border border-border bg-surface p-6 [animation-delay:240ms]"
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 id="judul-terbaru" className="flex items-center gap-3 text-section font-semibold tracking-[-0.01em]">
            <span className={cn("flex size-9 items-center justify-center rounded-[10px]", KELAS_NADA["amber"])}>
              <FileText aria-hidden className="size-[18px]" strokeWidth={1.8} />
            </span>
            Pemeriksaan terbaru
          </h2>
          <Button asChild variant="ghost" size="sm" pill>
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
          <div className="overflow-hidden rounded-[16px] bg-surface">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Pasien</TableHead>
                  <TableHead className="w-44">Tanggal</TableHead>
                  <TableHead className="w-44">Status</TableHead>
                  <TableHead className="w-28 text-right">
                    <span className="sr-only">Aksi</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {r.terbaru.slice(0, 4).map((t) => (
                  <TableRow key={t.id}>
                    <TableCell>
                      <SelPasien id={t.pasien.id} nama={t.pasien.nama} nomorRm={t.pasien.nomorRm} />
                    </TableCell>
                    <TableCell>
                      <SelTanggal
                        tanggal={formatTanggal(t.waktuKunjungan, r.zona, "pendek")}
                        jam={formatJam(t.waktuKunjungan, r.zona)}
                      />
                    </TableCell>
                    <TableCell>
                      <StatusPemeriksaanBadge status={t.status} koreksi={t.koreksiDraf} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant={t.status === "DRAF" ? "outline" : "ghost"} size="sm" pill>
                        <Link href={t.status === "DRAF" ? `/rekam-medis/${t.id}` : `/riwayat/${t.id}`}>
                          {t.status === "DRAF" ? "Lanjutkan" : "Lihat"}
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </>
  );
}
