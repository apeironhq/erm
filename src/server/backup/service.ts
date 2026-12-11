import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import {
  backupTerlambat,
  perluBackupHarian,
  pilihPraPembaruanDihapus,
  pilihUntukDihapus,
  type JenisBackup,
} from "@/lib/backup";
import { DomainError } from "@/lib/errors";
import { tulisAudit, verifikasiRantaiAudit } from "../audit";
import { db } from "../db";
import { buatBackupMain, hapusBerkasBackup, MainRpcError, type HasilBackupMain } from "../main-bridge";
import { profilPraktik } from "../profil";

export async function pengaturanBackup() {
  return (
    (await db.pengaturanBackup.findUnique({ where: { id: 1 } })) ??
    (await db.pengaturanBackup.create({ data: { id: 1 } }))
  );
}

export async function simpanPengaturanBackup(d: {
  lokasi: string | null;
  otomatis: boolean;
  retensiHarian: number;
  retensiMingguan: number;
}) {
  await db.$transaction(async (tx) => {
    const sebelum = await tx.pengaturanBackup.findUnique({ where: { id: 1 } });
    await tx.pengaturanBackup.upsert({ where: { id: 1 }, create: { id: 1, ...d }, update: d });
    await tulisAudit(tx, {
      aksi: "backup.pengaturan",
      entitas: "pengaturan_backup",
      entitasId: "1",
      ringkasan: {
        sebelum: sebelum
          ? {
              lokasi: sebelum.lokasi,
              otomatis: sebelum.otomatis,
              retensiHarian: sebelum.retensiHarian,
              retensiMingguan: sebelum.retensiMingguan,
            }
          : null,
        sesudah: d,
      },
    });
  });
}

export async function riwayatBackup(take = 20) {
  const rows = await db.backupRiwayat.findMany({ orderBy: { selesaiAt: "desc" }, take });
  return rows.map((r) => ({
    id: r.id,
    jenis: r.jenis as JenisBackup,
    status: r.status,
    lokasi: r.lokasi,
    ukuran: r.ukuran === null ? null : Number(r.ukuran),
    checksum: r.checksum,
    pesan: r.pesan,
    selesaiAt: r.selesaiAt.toISOString(),
  }));
}

export async function backupBerhasilTerakhir() {
  return db.backupRiwayat.findFirst({
    where: { status: "BERHASIL", jenis: { in: ["HARIAN", "MANUAL"] } },
    orderBy: { selesaiAt: "desc" },
    select: { selesaiAt: true, lokasi: true, jenis: true },
  });
}

export async function statusBackup(sekarang = new Date()) {
  const [terakhir, profil] = await Promise.all([
    backupBerhasilTerakhir(),
    // Profil dibaca sekali per permintaan (cache React); sebelumnya dibaca ulang hanya untuk createdAt.
    profilPraktik(),
  ]);
  return {
    terakhir: terakhir?.selesaiAt.toISOString() ?? null,
    terlambat: profil ? backupTerlambat(terakhir?.selesaiAt ?? null, profil.createdAt, sekarang) : false,
  };
}

export async function catatBackup(
  jenis: JenisBackup,
  dimulaiAt: Date,
  hasil: HasilBackupMain | null,
  pesan: string | null,
) {
  await db.$transaction(async (tx) => {
    const r = await tx.backupRiwayat.create({
      data: hasil
        ? {
            jenis,
            status: "BERHASIL",
            lokasi: hasil.lokasi,
            ukuran: BigInt(hasil.ukuran),
            checksum: hasil.checksum,
            schemaVersion: hasil.schemaVersion,
            dimulaiAt,
          }
        : { jenis, status: "GAGAL", pesan, dimulaiAt },
    });
    await tulisAudit(tx, {
      aksi: hasil ? "backup.berhasil" : "backup.gagal",
      entitas: "backup_riwayat",
      entitasId: r.id,
      ringkasan: hasil
        ? { jenis, lokasi: hasil.lokasi, ukuran: hasil.ukuran, checksum: hasil.checksum }
        : { jenis, pesan },
    });
  });
}

export type PelaksanaBackup = (jenis: JenisBackup, folder: string | null) => Promise<HasilBackupMain>;
export type PenghapusBerkas = (berkas: string) => Promise<unknown>;

export async function jalankanBackup(
  jenis: JenisBackup,
  pelaksana: PelaksanaBackup = buatBackupMain,
  penghapus: PenghapusBerkas = hapusBerkasBackup,
) {
  const p = await pengaturanBackup();
  const dimulaiAt = new Date();
  let hasil: HasilBackupMain;
  try {
    hasil = await pelaksana(jenis, p.lokasi);
  } catch (err) {
    const pesan =
      err instanceof MainRpcError || err instanceof Error
        ? err.message
        : "Backup gagal dibuat karena kendala tak dikenal.";
    await catatBackup(jenis, dimulaiAt, null, pesan.slice(0, 500));
    throw new DomainError("VALIDASI", pesan);
  }
  await catatBackup(jenis, dimulaiAt, hasil, null);
  await terapkanRetensi(p.retensiHarian, p.retensiMingguan, penghapus);
  return hasil;
}

async function hapusRiwayat(
  ada: { id: string; lokasi: string | null }[],
  hapus: Set<string>,
  penghapus: PenghapusBerkas,
) {
  for (const r of ada.filter((x) => hapus.has(x.id))) {
    try {
      if (r.lokasi) await penghapus(r.lokasi);
      await db.backupRiwayat.update({
        where: { id: r.id },
        data: { status: "DIHAPUS", pesan: "Dihapus oleh retensi" },
      });
    } catch {
      continue;
    }
  }
  return hapus.size;
}

export async function terapkanRetensi(
  harian: number,
  mingguan: number,
  penghapus: PenghapusBerkas = hapusBerkasBackup,
) {
  const ada = await db.backupRiwayat.findMany({
    where: { status: "BERHASIL", jenis: "HARIAN" },
    select: { id: true, jenis: true, selesaiAt: true, lokasi: true },
  });
  const hapus = new Set(
    pilihUntukDihapus(
      ada.map((r) => ({ id: r.id, jenis: r.jenis as JenisBackup, waktu: r.selesaiAt })),
      { harian, mingguan },
    ),
  );
  return hapusRiwayat(ada, hapus, penghapus);
}

/**
 * Backup sebelum pembaruan tidak ikut retensi harian/mingguan; simpan yang terbaru saja agar tidak menumpuk di
 * setiap pembaruan (APPLICATION_AUDIT.md B-07). Yang terbaru selalu tersisa untuk pemulihan pembaruan.
 */
export async function terapkanRetensiPraPembaruan(penghapus: PenghapusBerkas = hapusBerkasBackup) {
  const ada = await db.backupRiwayat.findMany({
    where: { status: "BERHASIL", jenis: "PRE_UPDATE" },
    select: { id: true, jenis: true, selesaiAt: true, lokasi: true },
  });
  const hapus = new Set(
    pilihPraPembaruanDihapus(ada.map((r) => ({ id: r.id, jenis: r.jenis as JenisBackup, waktu: r.selesaiAt }))),
  );
  return hapusRiwayat(ada, hapus, penghapus);
}

export async function backupOtomatis(
  sekarang = new Date(),
  pelaksana: PelaksanaBackup = buatBackupMain,
  penghapus: PenghapusBerkas = hapusBerkasBackup,
) {
  const [profil, p] = await Promise.all([
    db.profilPraktik.findUnique({ where: { id: 1 }, select: { id: true } }),
    pengaturanBackup(),
  ]);
  if (!profil || !p.otomatis) return { dijalankan: false as const, alasan: "nonaktif" };
  const terakhir = await db.backupRiwayat.findFirst({
    where: { status: "BERHASIL", jenis: { in: ["HARIAN", "MANUAL"] } },
    orderBy: { selesaiAt: "desc" },
    select: { selesaiAt: true },
  });
  if (!perluBackupHarian(terakhir?.selesaiAt ?? null, sekarang))
    return { dijalankan: false as const, alasan: "terbaru" };
  try {
    const hasil = await jalankanBackup("HARIAN", pelaksana, penghapus);
    return { dijalankan: true as const, hasil };
  } catch {
    return { dijalankan: true as const, hasil: null };
  }
}

export function urlDatabaseLain(nama: string) {
  const asal = process.env.DATABASE_URL;
  if (!asal) throw new Error("DATABASE_URL belum diatur");
  const u = new URL(asal);
  u.pathname = `/${nama}`;
  return u.toString();
}

export async function periksaDatabaseRestore(nama: string) {
  const klien = new PrismaClient({ adapter: new PrismaPg({ connectionString: urlDatabaseLain(nama), max: 2 }) });
  try {
    const [pasien, pemeriksaan, consent, pembayaran, audit, profil] = await Promise.all([
      klien.pasien.count(),
      klien.pemeriksaan.count(),
      klien.consent.count(),
      klien.pembayaran.count(),
      verifikasiRantaiAudit(klien),
      klien.profilPraktik.findUnique({ where: { id: 1 }, select: { namaPraktik: true, namaDokter: true } }),
    ]);
    return { pasien, pemeriksaan, consent, pembayaran, audit, profil };
  } finally {
    await klien.$disconnect();
  }
}

export async function ringkasanAktif() {
  const [pasien, pemeriksaan, consent, pembayaran] = await Promise.all([
    db.pasien.count(),
    db.pemeriksaan.count(),
    db.consent.count(),
    db.pembayaran.count(),
  ]);
  return { pasien, pemeriksaan, consent, pembayaran };
}

export async function catatRestoreSelesai(info: {
  backup: { appVersion: string; schemaVersion: string; createdAt: string; jenis: string };
  databaseSebelumnya: string;
  preRestore: HasilBackupMain | null;
}) {
  await db.$transaction(async (tx) => {
    if (info.preRestore) {
      await tx.backupRiwayat.create({
        data: {
          jenis: "PRE_RESTORE",
          status: "BERHASIL",
          lokasi: info.preRestore.lokasi,
          ukuran: BigInt(info.preRestore.ukuran),
          checksum: info.preRestore.checksum,
          schemaVersion: info.preRestore.schemaVersion,
          dimulaiAt: new Date(info.preRestore.dimulaiAt),
        },
      });
    }
    await tx.sesi.updateMany({
      where: { berakhirAt: null },
      data: { berakhirAt: new Date(), alasanBerakhir: "pemulihan" },
    });
    await tulisAudit(tx, {
      aksi: "restore.selesai",
      entitas: "database",
      ringkasan: {
        backupDibuat: info.backup.createdAt,
        jenisBackup: info.backup.jenis,
        versiAplikasiBackup: info.backup.appVersion,
        schemaVersion: info.backup.schemaVersion,
        databaseSebelumnya: info.databaseSebelumnya,
        preRestore: info.preRestore?.lokasi ?? null,
      },
    });
  });
}
