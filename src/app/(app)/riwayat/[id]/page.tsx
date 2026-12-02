import {
  CalendarCheck2,
  CircleSlash,
  FileText,
  Hash,
  History,
  Hourglass,
  Layers,
  ShieldCheck,
  Stethoscope,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { AvatarPasien } from "@/components/ui/identitas";
import { cn } from "@/lib/cn";
import { notFound, redirect } from "next/navigation";
import { StatusPemeriksaanBadge } from "@/components/rekam-medis/status-badge";
import { StatusSatusehatPemeriksaan } from "@/components/satusehat/status-satusehat";
import { statusPemeriksaan } from "@/server/satusehat/service";
import { DetailRiwayatTabs } from "@/components/riwayat/detail";
import { MenuDokumen } from "@/components/dokumen/menu-dokumen";
import { menuDokumenPemeriksaan } from "@/server/dokumen";
import { Button } from "@/components/ui/button";
import { formatJam, formatTanggal, formatUmur, isZonaPraktik, ZONA_DEFAULT } from "@/lib/time";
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

function Info({
  label,
  ikon: Ikon,
  mono,
  children,
}: {
  label: string;
  ikon: LucideIcon;
  mono?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 border-border @min-[1100px]:border-l @min-[1100px]:px-5 @min-[1100px]:first:border-l-0 @min-[1100px]:first:pl-0">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-surface-subtle text-muted-foreground">
        <Ikon aria-hidden className="size-4" strokeWidth={1.8} />
      </span>
      <div className="min-w-0">
        <dt className="text-caption text-muted-foreground">{label}</dt>
        <dd className={cn("truncate text-body font-semibold", mono && "font-mono")}>{children}</dd>
      </div>
    </div>
  );
}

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
  const [profil, kamus, ss] = await Promise.all([profilPraktik(), kamusKondisi(), statusPemeriksaan(id)]);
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
      <section className="@container mb-5 rounded-panel border border-border bg-surface p-6">
        <div className="flex flex-wrap items-start gap-x-5 gap-y-4">
          <AvatarPasien nama={nama} kunci={d.pasienTerkini.id} className="size-14 text-[18px]" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.02em]">{nama}</h1>
              <StatusPemeriksaanBadge status={d.pemeriksaan.status} />
            </div>
            <p className="text-body text-muted-foreground">
              Kunjungan ke-{d.pemeriksaan.nomorKunjungan} · {waktu(d.pemeriksaan.waktuKunjungan)}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <MenuDokumen
              item={menuDokumenPemeriksaan(d, n ?? (d.versi.status === "DIGANTIKAN" ? d.versi.nomor : null))}
              catatan={
                d.pemeriksaan.status === "BATAL"
                  ? "Dokumen ditandai dibatalkan"
                  : d.versi.status === "DIGANTIKAN"
                    ? `Versi ${d.versi.nomor} ditandai sudah digantikan`
                    : `Versi ${d.versi.nomor} yang berlaku`
              }
            />
            <Button asChild variant="outline">
              <Link href={`/pasien/${d.pasienTerkini.id}`}>
                <UserRound /> Profil pasien
              </Link>
            </Button>
            {d.pemeriksaan.status === "FINAL" && (
              <Button asChild variant="primary">
                <Link href={`/rekam-medis/${d.pemeriksaan.id}`}>
                  <FileText /> Buka di Rekam Medis
                </Link>
              </Button>
            )}
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-x-5 gap-y-4 border-t border-border pt-5 @min-[700px]:grid-cols-3 @min-[1100px]:grid-cols-5 @min-[1100px]:gap-x-0">
          <Info label="No. RM" ikon={Hash} mono>
            {rm}
          </Info>
          <Info label="Umur saat kunjungan" ikon={Hourglass}>
            {d.snapshotIdentitas ? formatUmur(d.snapshotIdentitas.umurSaatKunjungan) : "—"}
          </Info>
          <Info label="Dokter" ikon={Stethoscope}>
            {d.snapshotDokter?.nama ?? "—"}
          </Info>
          <Info label="Disahkan" ikon={CalendarCheck2}>
            {d.versi.disahkanAt ? formatTanggal(new Date(d.versi.disahkanAt), zona, "pendek") : "—"}
          </Info>
          <Info label="Versi" ikon={Layers}>
            {`Versi ${d.versi.nomor} · ${d.versi.jenis === "KOREKSI" ? "koreksi" : "awal"}`}
          </Info>
        </dl>
      </section>

      <div className="bertahap mb-5 grid items-stretch gap-5 xl:grid-cols-2">
        <section className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-5">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-[10px]",
                d.pemeriksaan.status === "BATAL"
                  ? "bg-tile-rose text-tile-rose-text"
                  : d.versi.status === "DIGANTIKAN"
                    ? "bg-tile-amber text-tile-amber-text"
                    : "bg-tile-mint text-tile-mint-text",
              )}
            >
              {d.pemeriksaan.status === "BATAL" ? (
                <CircleSlash aria-hidden className="size-[18px]" />
              ) : d.versi.status === "DIGANTIKAN" ? (
                <History aria-hidden className="size-[18px]" />
              ) : (
                <ShieldCheck aria-hidden className="size-[18px]" />
              )}
            </span>
            <div className="flex min-w-0 flex-col">
              <span className="text-panel font-semibold">
                {d.pemeriksaan.status === "BATAL"
                  ? "Pemeriksaan dibatalkan"
                  : d.versi.status === "DIGANTIKAN"
                    ? `Versi ${d.versi.nomor} telah digantikan`
                    : `Versi ${d.versi.nomor} berlaku`}
              </span>
              <span className="text-caption text-muted-foreground">
                {d.pemeriksaan.status === "BATAL"
                  ? `${d.pemeriksaan.batalAt ? `${waktu(d.pemeriksaan.batalAt)} · ` : ""}Alasan: ${d.pemeriksaan.batalAlasan}`
                  : d.versi.status === "DIGANTIKAN"
                    ? `Digantikan oleh versi ${d.versi.digantikanOleh?.nomor ?? ""}${d.versi.digantikanOleh?.disahkanAt ? ` pada ${waktu(d.versi.digantikanOleh.disahkanAt)}` : ""}`
                    : `Disahkan ${d.versi.disahkanAt ? waktu(d.versi.disahkanAt) : ""}${d.versi.jenis === "KOREKSI" && d.versi.koreksiAlasan ? ` · Koreksi: ${d.versi.koreksiAlasan}` : ""}`}
              </span>
            </div>
          </div>
          {d.versiDaftar.length > 1 && (
            <nav aria-label="Versi pemeriksaan" className="flex flex-col gap-1.5 border-t border-border pt-4">
              {d.versiDaftar.map((v) => {
                const ini = v.nomor === d.versi.nomor;
                return (
                  <Link
                    key={v.nomor}
                    href={`/riwayat/${d.pemeriksaan.id}?versi=${v.nomor}`}
                    aria-current={ini ? "page" : undefined}
                    className={cn(
                      "flex h-10 items-center gap-3 rounded-field px-3 text-body transition-colors",
                      ini ? "bg-surface-selected font-medium text-primary-text" : "hover:bg-surface-hover",
                    )}
                  >
                    <Layers aria-hidden className="size-4" />
                    Versi {v.nomor} · {v.jenis === "KOREKSI" ? "koreksi" : "awal"}
                    <span className="ml-auto text-caption text-muted-foreground">
                      {LABEL_VERSI[v.status] ?? v.status}
                    </span>
                  </Link>
                );
              })}
            </nav>
          )}
        </section>

        {d.pemeriksaan.status === "FINAL" ? (
          <StatusSatusehatPemeriksaan
            pemeriksaanId={d.pemeriksaan.id}
            status={ss.status}
            masalah={ss.rincian
              .filter((r) => (r.status === "GAGAL" || r.status === "PERLU_TINJAUAN") && r.error)
              .map((r) => ({ resourceType: r.resourceType, error: r.error! }))}
          />
        ) : (
          <div />
        )}
      </div>

      <DetailRiwayatTabs d={d} kamus={kamus} zona={zona} />
    </div>
  );
}
