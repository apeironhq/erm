import { addHari, formatTanggalIso, isTanggalValid } from "./time";

/**
 * Periode untuk filter daftar (Riwayat, Rekam Medis, Audit) dan ekspor (EXPORT_AUDIT.md E5).
 * Semua dihitung sebagai tanggal kalender di zona waktu praktik; "rentang" memakai tanggal dari dan sampai.
 */
export const PERIODE = {
  hari: "Hari ini",
  minggu: "7 hari terakhir",
  bulan: "30 hari terakhir",
  bulanIni: "Bulan ini",
  bulanLalu: "Bulan lalu",
  tahunIni: "Tahun ini",
  semua: "Semua waktu",
  rentang: "Pilih tanggal",
} as const;
export type Periode = keyof typeof PERIODE;

export const DAFTAR_PERIODE = Object.keys(PERIODE) as [Periode, ...Periode[]];

/** Periode tanpa rentang bebas, untuk tempat yang tidak punya pemilih tanggal. */
export const PERIODE_PRESET = DAFTAR_PERIODE.filter((p) => p !== "rentang");

export type FilterPeriode = { periode: Periode; dari: string | null; sampai: string | null };

export const PERIODE_SEMUA: FilterPeriode = { periode: "semua", dari: null, sampai: null };

export function isPeriode(v: unknown): v is Periode {
  return typeof v === "string" && Object.hasOwn(PERIODE, v);
}

const tanggal = (v: unknown) => (typeof v === "string" && isTanggalValid(v) ? v : null);

/**
 * Membaca periode dari parameter URL. Rentang tanpa tanggal sama sekali kembali ke bawaan, tanggal yang
 * terbalik ditukar, sehingga apa pun isinya hasilnya selalu sah.
 */
export function bacaPeriode(
  sp: { periode?: unknown; dari?: unknown; sampai?: unknown },
  bawaan: Periode = "semua",
): FilterPeriode {
  const periode = isPeriode(sp.periode) ? sp.periode : bawaan;
  if (periode !== "rentang") return { periode, dari: null, sampai: null };
  let dari = tanggal(sp.dari);
  let sampai = tanggal(sp.sampai);
  if (!dari && !sampai) return { periode: bawaan, dari: null, sampai: null };
  if (dari && sampai && dari > sampai) [dari, sampai] = [sampai, dari];
  return { periode, dari, sampai };
}

/** Parameter URL untuk periode; kosong bila sama dengan bawaan. */
export function parameterPeriode(f: FilterPeriode, bawaan: Periode = "semua"): Record<string, string> {
  if (f.periode === bawaan) return {};
  if (f.periode !== "rentang") return { periode: f.periode };
  return { periode: "rentang", ...(f.dari ? { dari: f.dari } : {}), ...(f.sampai ? { sampai: f.sampai } : {}) };
}

const awalBulan = (iso: string) => `${iso.slice(0, 8)}01`;

/**
 * Tanggal awal dan akhir (inklusif, YYYY-MM-DD) untuk periode, relatif terhadap hari ini di zona praktik.
 * null berarti tidak dibatasi di sisi itu.
 */
export function rentangTanggal(f: FilterPeriode, hariIni: string): { dari: string | null; sampai: string | null } {
  switch (f.periode) {
    case "hari":
      return { dari: hariIni, sampai: hariIni };
    case "minggu":
      return { dari: addHari(hariIni, -6), sampai: hariIni };
    case "bulan":
      return { dari: addHari(hariIni, -29), sampai: hariIni };
    case "bulanIni":
      return { dari: awalBulan(hariIni), sampai: hariIni };
    case "bulanLalu": {
      const akhir = addHari(awalBulan(hariIni), -1);
      return { dari: awalBulan(akhir), sampai: akhir };
    }
    case "tahunIni":
      return { dari: `${hariIni.slice(0, 4)}-01-01`, sampai: hariIni };
    case "rentang":
      return { dari: f.dari, sampai: f.sampai };
    case "semua":
      return { dari: null, sampai: null };
  }
}

/** "1 Nov 2026 – 30 Nov 2026", "Sejak 1 Nov 2026", atau "Semua waktu". */
export function labelRentang(r: { dari: string | null; sampai: string | null }, gaya: "panjang" | "pendek" = "pendek") {
  const f = (iso: string) => formatTanggalIso(iso, gaya);
  if (r.dari && r.sampai) return r.dari === r.sampai ? f(r.dari) : `${f(r.dari)} – ${f(r.sampai)}`;
  if (r.dari) return `Sejak ${f(r.dari)}`;
  if (r.sampai) return `Sampai ${f(r.sampai)}`;
  return PERIODE.semua;
}

/** Label periode untuk keterangan filter, mis. "Bulan lalu (1 Nov 2026 – 30 Nov 2026)". */
export function labelPeriode(f: FilterPeriode, hariIni: string, gaya: "panjang" | "pendek" = "pendek") {
  if (f.periode === "semua") return PERIODE.semua;
  const rentang = labelRentang(rentangTanggal(f, hariIni), gaya);
  return f.periode === "rentang" ? rentang : `${PERIODE[f.periode]} (${rentang})`;
}

/** Bagian nama berkas, mis. "2026-11-01_2026-11-30"; null bila tidak dibatasi. */
export function bagianNamaPeriode(f: FilterPeriode, hariIni: string) {
  const r = rentangTanggal(f, hariIni);
  if (!r.dari && !r.sampai) return null;
  if (r.dari && r.sampai) return r.dari === r.sampai ? r.dari : `${r.dari}_${r.sampai}`;
  return r.dari ? `sejak-${r.dari}` : `sampai-${r.sampai}`;
}
