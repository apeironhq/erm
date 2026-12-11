export type JenisBackup = "HARIAN" | "MANUAL" | "PRE_RESTORE" | "PRE_UPDATE";

export const LABEL_JENIS_BACKUP: Record<JenisBackup, string> = {
  HARIAN: "Harian otomatis",
  MANUAL: "Manual",
  PRE_RESTORE: "Sebelum pemulihan",
  PRE_UPDATE: "Sebelum pembaruan",
};

export const BATAS_TERLAMBAT_JAM = 24;
export const JEDA_HARIAN_JAM = 20;

export type BerkasRetensi = { id: string; jenis: JenisBackup; waktu: Date };

function kunciMinggu(d: Date) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const hari = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - hari + 3);
  const awalTahun = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  const minggu =
    1 + Math.round(((t.getTime() - awalTahun.getTime()) / 86_400_000 - 3 + ((awalTahun.getUTCDay() + 6) % 7)) / 7);
  return `${t.getUTCFullYear()}-${String(minggu).padStart(2, "0")}`;
}

export function pilihUntukDihapus(daftar: BerkasRetensi[], retensi: { harian: number; mingguan: number }) {
  const harian = daftar.filter((b) => b.jenis === "HARIAN").sort((a, b) => b.waktu.getTime() - a.waktu.getTime());
  const simpan = new Set(harian.slice(0, retensi.harian).map((b) => b.id));
  const mingguDisimpan = new Set<string>();
  for (const b of harian) {
    const k = kunciMinggu(b.waktu);
    if (mingguDisimpan.has(k)) continue;
    if (mingguDisimpan.size >= retensi.mingguan) break;
    mingguDisimpan.add(k);
    simpan.add(b.id);
  }
  return harian.filter((b) => !simpan.has(b.id)).map((b) => b.id);
}

/** Jumlah backup "sebelum pembaruan" yang disimpan; yang lebih lama dihapus (APPLICATION_AUDIT.md B-07). */
export const SIMPAN_PRA_PEMBARUAN = 5;

export function pilihPraPembaruanDihapus(daftar: BerkasRetensi[], simpan = SIMPAN_PRA_PEMBARUAN) {
  return daftar
    .filter((b) => b.jenis === "PRE_UPDATE")
    .sort((a, b) => b.waktu.getTime() - a.waktu.getTime())
    .slice(Math.max(1, simpan))
    .map((b) => b.id);
}

export function perluBackupHarian(terakhir: Date | null, sekarang: Date) {
  return !terakhir || sekarang.getTime() - terakhir.getTime() >= JEDA_HARIAN_JAM * 3_600_000;
}

export function backupTerlambat(terakhir: Date | null, sejak: Date, sekarang: Date) {
  const acuan = terakhir ?? sejak;
  return sekarang.getTime() - acuan.getTime() > BATAS_TERLAMBAT_JAM * 3_600_000;
}

/**
 * Di bawah ambang ini status bar memperingatkan bahwa ruang drive data menipis (APPLICATION_AUDIT.md A-11, R-04):
 * backup harian, pembaruan, dan PostgreSQL perlu ruang kosong. Target perangkat minimum 10 GB (PRD §16.1).
 */
export const AMBANG_RUANG_DISK = 5 * 1024 ** 3;

export function ruangDiskRendah(bebas: number | null | undefined) {
  return typeof bebas === "number" && Number.isFinite(bebas) && bebas >= 0 && bebas < AMBANG_RUANG_DISK;
}

/** Di bawah ambang ini backup, pembaruan, dan database dapat gagal; aplikasi memperingatkan lebih tegas. */
export const AMBANG_RUANG_KRITIS = 2 * 1024 ** 3;

export function ruangDiskKritis(bebas: number | null | undefined) {
  return ruangDiskRendah(bebas) && (bebas as number) < AMBANG_RUANG_KRITIS;
}

/** Pesan kekurangan ruang yang menyebut kebutuhan dan sisa, agar pengguna tahu berapa yang perlu dikosongkan. */
export function pesanRuangKurang(awal: string, perlu: number, tersedia: number) {
  return `${awal} Perlu sekitar ${formatUkuran(perlu)}, tersedia ${formatUkuran(tersedia)}.`;
}

export function formatUkuran(byte: number) {
  if (byte < 1024) return `${byte} B`;
  const satuan = ["KB", "MB", "GB", "TB"];
  let n = byte / 1024;
  let i = 0;
  while (n >= 1024 && i < satuan.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toLocaleString("id-ID", { maximumFractionDigits: 1 })} ${satuan[i]}`;
}
