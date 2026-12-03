import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { waktuPeriode } from "./riwayat";
import { db } from "./db";
import type { Periode } from "@/lib/schemas/pemeriksaan";

export const KATEGORI_AUDIT = {
  semua: { label: "Semua aktivitas", awalan: [] as string[] },
  sesi: { label: "Login dan sesi", awalan: ["sesi.", "login.", "akun.", "pemulihan.", "verifikasi."] },
  pasien: { label: "Pasien", awalan: ["pasien."] },
  pemeriksaan: { label: "Pemeriksaan", awalan: ["pemeriksaan.", "odontogram."] },
  consent: { label: "Consent", awalan: ["consent."] },
  pembayaran: { label: "Pembayaran", awalan: ["pembayaran."] },
  master: { label: "Data master", awalan: ["master.", "icd10."] },
  backup: { label: "Backup, pemulihan, dan pembaruan", awalan: ["backup.", "restore.", "audit.", "pembaruan."] },
  satusehat: { label: "SATUSEHAT", awalan: ["satusehat."] },
  dokumen: { label: "Dokumen dan ekspor", awalan: ["dokumen.", "ekspor."] },
  pengaturan: { label: "Profil dan pengaturan", awalan: ["profil.", "keamanan.", "setup."] },
} as const;

export type KategoriAudit = keyof typeof KATEGORI_AUDIT;

export const UKURAN_AUDIT = 50;

export async function daftarAudit(f: { kategori: KategoriAudit; periode: Periode; sebelum: bigint | null }) {
  const where: Prisma.AuditLogWhereInput = {};
  const awalan = KATEGORI_AUDIT[f.kategori].awalan;
  if (awalan.length) where.OR = awalan.map((a) => ({ aksi: { startsWith: a } }));
  const waktu = await waktuPeriode({ periode: f.periode });
  if (waktu) where.waktu = waktu;
  if (f.sebelum !== null) where.seq = { lt: f.sebelum };
  const rows = await db.auditLog.findMany({
    where,
    orderBy: { seq: "desc" },
    take: UKURAN_AUDIT + 1,
    select: { seq: true, waktu: true, aksi: true, entitas: true, entitasId: true, ringkasan: true },
  });
  const lebih = rows.length > UKURAN_AUDIT;
  const data = (lebih ? rows.slice(0, UKURAN_AUDIT) : rows).map((r) => ({
    seq: r.seq.toString(),
    waktu: r.waktu,
    aksi: r.aksi,
    entitas: r.entitas,
    entitasId: r.entitasId,
    ringkasan: r.ringkasan as Record<string, unknown>,
  }));
  return { data, berikutnya: lebih ? data[data.length - 1].seq : null };
}
