export type UkuranKertas = "58" | "80" | "a5" | "a4";

export const UKURAN_KERTAS: Record<
  UkuranKertas,
  {
    label: string;
    keterangan: string;
    lebarMm: number;
    /** Lebar halaman yang dikirim ke printer. Thermal memakai lebar cetak kepala printer, bukan lebar gulungan kertas. */
    lebarCetakMm: number;
    tinggiMm: number | null;
    thermal: boolean;
  }
> = {
  // Driver thermal (mis. POS-80) hanya mengenal kertas 72 mm (576 titik) atau 48 mm (384 titik).
  // Halaman selebar gulungan (80/58 mm) diterima tanpa galat, tetapi printer hanya menggulung kertas kosong.
  "58": {
    label: "Thermal 58 mm",
    keterangan: "Struk kasir kecil",
    lebarMm: 58,
    lebarCetakMm: 48,
    tinggiMm: null,
    thermal: true,
  },
  "80": {
    label: "Thermal 80 mm",
    keterangan: "Struk kasir standar",
    lebarMm: 80,
    lebarCetakMm: 72,
    tinggiMm: null,
    thermal: true,
  },
  a5: { label: "A5", keterangan: "148 × 210 mm", lebarMm: 148, lebarCetakMm: 148, tinggiMm: 210, thermal: false },
  a4: { label: "A4", keterangan: "210 × 297 mm", lebarMm: 210, lebarCetakMm: 210, tinggiMm: 297, thermal: false },
};

export const DAFTAR_UKURAN = Object.keys(UKURAN_KERTAS) as UkuranKertas[];

export function isUkuranKertas(v: unknown): v is UkuranKertas {
  return typeof v === "string" && Object.hasOwn(UKURAN_KERTAS, v);
}

export type PengaturanPrinter = {
  perangkat: string | null;
  ukuran: UkuranKertas;
  salinan: number;
  otomatis: boolean;
};

export const PRINTER_BAWAAN: PengaturanPrinter = { perangkat: null, ukuran: "80", salinan: 1, otomatis: false };

export function rapikanPengaturanPrinter(v: unknown): PengaturanPrinter {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const salinan = Number(o.salinan);
  return {
    perangkat: typeof o.perangkat === "string" && o.perangkat.trim() ? o.perangkat.trim().slice(0, 200) : null,
    ukuran: isUkuranKertas(o.ukuran) ? o.ukuran : PRINTER_BAWAAN.ukuran,
    salinan: Number.isInteger(salinan) && salinan >= 1 && salinan <= 5 ? salinan : 1,
    otomatis: o.otomatis === true,
  };
}

export function nomorKuitansi(tanggalBayarIso: string, nomorRm: string, nomorKunjungan: number, revisi: number) {
  const rm = nomorRm.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const dasar = `KW-${tanggalBayarIso.replaceAll("-", "")}-${rm}-${String(nomorKunjungan).padStart(2, "0")}`;
  return revisi > 1 ? `${dasar}-R${revisi}` : dasar;
}

const SATUAN = [
  "",
  "satu",
  "dua",
  "tiga",
  "empat",
  "lima",
  "enam",
  "tujuh",
  "delapan",
  "sembilan",
  "sepuluh",
  "sebelas",
];

function eja(n: number): string {
  if (n < 12) return SATUAN[n];
  if (n < 20) return `${eja(n - 10)} belas`;
  if (n < 100) return `${eja(Math.floor(n / 10))} puluh ${eja(n % 10)}`.trim();
  if (n < 200) return `seratus ${eja(n - 100)}`.trim();
  if (n < 1000) return `${eja(Math.floor(n / 100))} ratus ${eja(n % 100)}`.trim();
  if (n < 2000) return `seribu ${eja(n - 1000)}`.trim();
  if (n < 1_000_000) return `${eja(Math.floor(n / 1000))} ribu ${eja(n % 1000)}`.trim();
  if (n < 1_000_000_000) return `${eja(Math.floor(n / 1_000_000))} juta ${eja(n % 1_000_000)}`.trim();
  if (n < 1_000_000_000_000) return `${eja(Math.floor(n / 1_000_000_000))} miliar ${eja(n % 1_000_000_000)}`.trim();
  return `${eja(Math.floor(n / 1_000_000_000_000))} triliun ${eja(n % 1_000_000_000_000)}`.trim();
}

export function terbilang(rupiah: number) {
  const n = Math.floor(Math.abs(rupiah));
  const kata = n === 0 ? "nol" : eja(n).replace(/\s+/g, " ");
  return `${kata.charAt(0).toUpperCase()}${kata.slice(1)} rupiah`;
}
