import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { StatusPemeriksaanBadge } from "@/components/rekam-medis/status-badge";
import { DetailRiwayatTabs } from "@/components/riwayat/detail";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { formatJam, formatTanggal, isZonaPraktik, ZONA_DEFAULT } from "@/lib/time";
import { db } from "@/server/db";
import { kamusKondisi } from "@/server/pemeriksaan/odontogram";
import { catatBukaPemeriksaan } from "@/server/pemeriksaan/service";
import { profilPraktik } from "@/server/profil";
import { detailRiwayat } from "@/server/riwayat";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

const LABEL_VERSI: Record<string, string> = {
  DISAHKAN: "berlaku",
  DIGANTIKAN: "digantikan",
  DIBUANG: "dibatalkan",
};

export default async function DetailRiwayatPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ versi?: string }>;
}) {
  const { id } = await params;
  const { versi } = await searchParams;
  if (!UUID.test(id)) notFound();
  const n = versi && /^[0-9]{1,3}$/.test(versi) ? Number(versi) : null;
  const d = await detailRiwayat(id, n);
  if (!d) {
    const ada = await db.pemeriksaan.findUnique({ where: { id }, select: { status: true } });
    if (ada?.status === "DRAF") redirect(`/rekam-medis/${id}`);
    notFound();
  }
  const [profil, kamus] = await Promise.all([profilPraktik(), kamusKondisi()]);
  await catatBukaPemeriksaan(id);
  const zona = isZonaPraktik(profil?.zonaWaktu) ? profil.zonaWaktu : ZONA_DEFAULT;
  const nama = d.snapshotIdentitas?.nama ?? d.pasienTerkini.nama;
  const rm = d.snapshotIdentitas?.nomorRm ?? d.pasienTerkini.nomorRm;
  const waktu = (iso: string) => `${formatTanggal(new Date(iso), zona, "panjang")} ${formatJam(new Date(iso), zona)}`;

  return (
    <div className="flex flex-col">
      <nav aria-label="Lokasi" className="mb-2 text-caption text-muted-foreground">
        <Link href="/riwayat" className="hover:text-foreground hover:underline">
          Riwayat Pemeriksaan
        </Link>{" "}
        / Detail Pemeriksaan
      </nav>
      <header className="flex flex-wrap items-start justify-between gap-4 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-page font-semibold">{nama}</h1>
            <StatusPemeriksaanBadge status={d.pemeriksaan.status} />
          </div>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-body text-muted-foreground">
            <span className="font-mono text-foreground">{rm}</span>
            <span>
              Kunjungan ke-{d.pemeriksaan.nomorKunjungan} · {waktu(d.pemeriksaan.waktuKunjungan)}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/pasien/${d.pasienTerkini.id}`}>Profil pasien</Link>
          </Button>
          {d.pemeriksaan.status === "FINAL" && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/rekam-medis/${d.pemeriksaan.id}`}>Buka di Rekam Medis</Link>
            </Button>
          )}
        </div>
      </header>

      {d.versiDaftar.length > 1 && (
        <nav aria-label="Versi pemeriksaan" className="mb-4 flex flex-wrap items-center gap-2 text-body">
          <span className="text-muted-foreground">Versi:</span>
          {d.versiDaftar.map((v) => (
            <Button key={v.nomor} asChild variant={v.nomor === d.versi.nomor ? "secondary" : "ghost"} size="sm">
              <Link
                href={`/riwayat/${d.pemeriksaan.id}?versi=${v.nomor}`}
                aria-current={v.nomor === d.versi.nomor ? "page" : undefined}
              >
                Versi {v.nomor} · {v.jenis === "KOREKSI" ? "koreksi" : "awal"} · {LABEL_VERSI[v.status] ?? v.status}
              </Link>
            </Button>
          ))}
        </nav>
      )}

      {d.pemeriksaan.status === "BATAL" ? (
        <Alert tone="danger" title="Pemeriksaan dibatalkan" className="mb-4">
          {d.pemeriksaan.batalAt ? `${waktu(d.pemeriksaan.batalAt)}. ` : ""}Alasan: {d.pemeriksaan.batalAlasan}
        </Alert>
      ) : d.versi.status === "DIGANTIKAN" ? (
        <Alert tone="warning" title={`Versi ${d.versi.nomor} telah digantikan`} className="mb-4">
          Disahkan {d.versi.disahkanAt ? waktu(d.versi.disahkanAt) : ""}. Digantikan oleh versi{" "}
          {d.versi.digantikanOleh?.nomor}
          {d.versi.digantikanOleh?.disahkanAt ? ` pada ${waktu(d.versi.digantikanOleh.disahkanAt)}` : ""}.
        </Alert>
      ) : (
        <Alert tone="success" title={`Versi ${d.versi.nomor} berlaku`} className="mb-4">
          Disahkan {d.versi.disahkanAt ? waktu(d.versi.disahkanAt) : ""}
          {d.versi.jenis === "KOREKSI" && d.versi.koreksiAlasan ? `. Koreksi: ${d.versi.koreksiAlasan}` : ""}.
        </Alert>
      )}

      <DetailRiwayatTabs d={d} kamus={kamus} zona={zona} />
    </div>
  );
}
