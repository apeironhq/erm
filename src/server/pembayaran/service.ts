import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/errors";
import type { PembayaranData } from "@/lib/schemas/pembayaran";
import { tulisAudit } from "../audit";
import { db } from "../db";
import { dariTanggal, keTanggal } from "../pasien/service";

type Tx = Prisma.TransactionClient;

export type DataPembayaran = {
  nominal: number;
  tanggalBayar: string;
  catatan: string | null;
  revisi: number;
  diubahAt: string;
};

export type RevisiPembayaran = {
  id: string;
  nominalSebelum: number | null;
  nominalSesudah: number | null;
  tanggalSebelum: string | null;
  tanggalSesudah: string | null;
  catatanSebelum: string | null;
  catatanSesudah: string | null;
  alasan: string;
  dibuatAt: string;
};

type Baris = { nominal: bigint; tanggalBayar: Date; catatan: string | null; revisi: number; diubahAt: Date };

function keData(p: Baris): DataPembayaran {
  return {
    nominal: Number(p.nominal),
    tanggalBayar: dariTanggal(p.tanggalBayar),
    catatan: p.catatan,
    revisi: p.revisi,
    diubahAt: p.diubahAt.toISOString(),
  };
}

export async function ambilPembayaran(pemeriksaanId: string) {
  const [p, riwayat] = await Promise.all([
    db.pembayaran.findUnique({ where: { pemeriksaanId } }),
    db.pembayaranRevisi.findMany({ where: { pemeriksaanId }, orderBy: { dibuatAt: "asc" } }),
  ]);
  return {
    pembayaran: p ? keData(p) : null,
    riwayat: riwayat.map((r): RevisiPembayaran => ({
      id: r.id,
      nominalSebelum: r.nominalSebelum === null ? null : Number(r.nominalSebelum),
      nominalSesudah: r.nominalSesudah === null ? null : Number(r.nominalSesudah),
      tanggalSebelum: r.tanggalSebelum ? dariTanggal(r.tanggalSebelum) : null,
      tanggalSesudah: r.tanggalSesudah ? dariTanggal(r.tanggalSesudah) : null,
      catatanSebelum: r.catatanSebelum,
      catatanSesudah: r.catatanSesudah,
      alasan: r.alasan,
      dibuatAt: r.dibuatAt.toISOString(),
    })),
  };
}

function sama(p: Baris, d: PembayaranData) {
  return Number(p.nominal) === d.nominal && dariTanggal(p.tanggalBayar) === d.tanggalBayar && p.catatan === d.catatan;
}

function wajibAlasan(alasan: string | null) {
  if (!alasan)
    throw new DomainError("VALIDASI", "Perubahan pembayaran setelah finalisasi wajib disertai alasan.", {
      alasan: "Alasan wajib diisi",
    });
  return alasan;
}

async function kunciPemeriksaan(tx: Tx, pemeriksaanId: string) {
  const [p] = await tx.$queryRaw<{ status: string }[]>`
    SELECT status::text FROM pemeriksaan WHERE id = ${pemeriksaanId}::uuid FOR UPDATE`;
  if (!p) throw new DomainError("TIDAK_DITEMUKAN");
  if (p.status === "BATAL") throw new DomainError("TIDAK_DIIZINKAN", "Pemeriksaan ini sudah dibatalkan.");
  return p.status as "DRAF" | "FINAL";
}

export async function simpanPembayaran(
  pemeriksaanId: string,
  revisiHarapan: number,
  d: PembayaranData,
  alasan: string | null,
): Promise<DataPembayaran> {
  return db.$transaction(async (tx) => {
    const status = await kunciPemeriksaan(tx, pemeriksaanId);
    const ada = await tx.pembayaran.findUnique({ where: { pemeriksaanId } });
    if (!ada) {
      if (revisiHarapan !== 0) throw new DomainError("KONFLIK_REVISI");
      const baru = await tx.pembayaran.create({
        data: {
          pemeriksaanId,
          nominal: BigInt(d.nominal),
          tanggalBayar: keTanggal(d.tanggalBayar),
          catatan: d.catatan,
        },
      });
      await tulisAudit(tx, {
        aksi: "pembayaran.catat",
        entitas: "pemeriksaan",
        entitasId: pemeriksaanId,
        ringkasan: { nominal: d.nominal, tanggalBayar: d.tanggalBayar, statusPemeriksaan: status },
      });
      return keData(baru);
    }
    if (sama(ada, d)) return keData(ada);
    if (ada.revisi !== revisiHarapan) throw new DomainError("KONFLIK_REVISI");
    if (status === "FINAL") {
      const a = wajibAlasan(alasan);
      await tx.$executeRaw`
        INSERT INTO pembayaran_revisi (id, pemeriksaan_id, nominal_sebelum, nominal_sesudah, tanggal_sebelum,
          tanggal_sesudah, catatan_sebelum, catatan_sesudah, alasan)
        VALUES (gen_random_uuid(), ${pemeriksaanId}::uuid, ${ada.nominal}, ${BigInt(d.nominal)},
          ${dariTanggal(ada.tanggalBayar)}::date, ${d.tanggalBayar}::date, ${ada.catatan}, ${d.catatan}, ${a})`;
    }
    const hasil = await tx.pembayaran.update({
      where: { pemeriksaanId },
      data: {
        nominal: BigInt(d.nominal),
        tanggalBayar: keTanggal(d.tanggalBayar),
        catatan: d.catatan,
        revisi: { increment: 1 },
      },
    });
    await tulisAudit(tx, {
      aksi: "pembayaran.ubah",
      entitas: "pemeriksaan",
      entitasId: pemeriksaanId,
      ringkasan: {
        sebelum: { nominal: Number(ada.nominal), tanggalBayar: dariTanggal(ada.tanggalBayar) },
        sesudah: { nominal: d.nominal, tanggalBayar: d.tanggalBayar },
        statusPemeriksaan: status,
        alasan: status === "FINAL" ? alasan : null,
      },
    });
    return keData(hasil);
  });
}

export async function hapusPembayaran(pemeriksaanId: string, revisi: number, alasan: string | null) {
  await db.$transaction(async (tx) => {
    const status = await kunciPemeriksaan(tx, pemeriksaanId);
    const ada = await tx.pembayaran.findUnique({ where: { pemeriksaanId } });
    if (!ada) return;
    if (ada.revisi !== revisi) throw new DomainError("KONFLIK_REVISI");
    if (status === "FINAL") {
      const a = wajibAlasan(alasan);
      await tx.$executeRaw`
        INSERT INTO pembayaran_revisi (id, pemeriksaan_id, nominal_sebelum, tanggal_sebelum, catatan_sebelum, alasan)
        VALUES (gen_random_uuid(), ${pemeriksaanId}::uuid, ${ada.nominal}, ${dariTanggal(ada.tanggalBayar)}::date,
          ${ada.catatan}, ${a})`;
    }
    await tx.pembayaran.delete({ where: { pemeriksaanId } });
    await tulisAudit(tx, {
      aksi: "pembayaran.hapus",
      entitas: "pemeriksaan",
      entitasId: pemeriksaanId,
      ringkasan: {
        nominal: Number(ada.nominal),
        statusPemeriksaan: status,
        alasan: status === "FINAL" ? alasan : null,
      },
    });
  });
}
