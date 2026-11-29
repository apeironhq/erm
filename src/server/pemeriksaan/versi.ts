import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/errors";

type Tx = Prisma.TransactionClient;

export async function versiKerja(tx: Tx, pemeriksaanId: string) {
  const [p] = await tx.$queryRaw<
    { id: string; status: string; versi_aktif_id: string | null; pasien_id: string; waktu_kunjungan: Date }[]
  >`SELECT id, status::text, versi_aktif_id, pasien_id, waktu_kunjungan FROM pemeriksaan WHERE id = ${pemeriksaanId}::uuid FOR UPDATE`;
  if (!p) throw new DomainError("TIDAK_DITEMUKAN");
  if (p.status === "BATAL") throw new DomainError("TIDAK_DIIZINKAN", "Pemeriksaan ini sudah dibatalkan.");
  const versi = await tx.pemeriksaanVersi.findFirst({
    where: { pemeriksaanId, status: "DRAF" },
    select: { id: true, jenis: true, revisi: true, riwayatDikonfirmasiAt: true, nomorVersi: true },
  });
  if (!versi)
    throw new DomainError("TIDAK_DIIZINKAN", "Pemeriksaan ini sudah final. Buat koreksi untuk mengubah isinya.");
  return {
    pemeriksaan: {
      id: p.id,
      status: p.status as "DRAF" | "FINAL",
      versiAktifId: p.versi_aktif_id,
      pasienId: p.pasien_id,
      waktuKunjungan: p.waktu_kunjungan,
    },
    versi,
  };
}
