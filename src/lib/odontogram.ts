export type Dentisi = "PERMANEN" | "SULUNG" | "CAMPURAN";
export type KodePermukaan = "M" | "D" | "O_I" | "B_L" | "L_P";
export type KodePermukaanTemuan = KodePermukaan | "UTUH";
export type Wilayah = "atas" | "bawah" | "kiri" | "kanan" | "tengah";
export type StatusGigi = "BELUM_DIPERIKSA" | "NORMAL" | "ADA_TEMUAN";

export const PERMUKAAN: KodePermukaan[] = ["M", "D", "O_I", "B_L", "L_P"];
export const JUMLAH_KOLOM = 16;

export const LABEL_DENTISI: Record<Dentisi, string> = {
  PERMANEN: "Permanen",
  SULUNG: "Sulung",
  CAMPURAN: "Campuran",
};

export const LABEL_STATUS_GIGI: Record<StatusGigi, string> = {
  BELUM_DIPERIKSA: "Belum diperiksa",
  NORMAL: "Normal",
  ADA_TEMUAN: "Ada temuan",
};

type Baris = { id: string; rahang: "atas" | "bawah"; jenis: "permanen" | "sulung"; kiri: number[]; kanan: number[] };

const turun = (dari: number, jumlah: number) => Array.from({ length: jumlah }, (_, i) => dari - i);
const naik = (dari: number, jumlah: number) => Array.from({ length: jumlah }, (_, i) => dari + i);

export const BARIS: Baris[] = [
  { id: "atas-permanen", rahang: "atas", jenis: "permanen", kiri: turun(18, 8), kanan: naik(21, 8) },
  { id: "atas-sulung", rahang: "atas", jenis: "sulung", kiri: turun(55, 5), kanan: naik(61, 5) },
  { id: "bawah-sulung", rahang: "bawah", jenis: "sulung", kiri: turun(85, 5), kanan: naik(71, 5) },
  { id: "bawah-permanen", rahang: "bawah", jenis: "permanen", kiri: turun(48, 8), kanan: naik(31, 8) },
];

export function kuadran(fdi: number) {
  return Math.floor(fdi / 10);
}

export function nomorGigi(fdi: number) {
  return fdi % 10;
}

export function isSulung(fdi: number) {
  return kuadran(fdi) >= 5;
}

export function isFdiValid(fdi: number) {
  const k = kuadran(fdi);
  const n = nomorGigi(fdi);
  if (!Number.isInteger(fdi)) return false;
  if (k >= 1 && k <= 4) return n >= 1 && n <= 8;
  if (k >= 5 && k <= 8) return n >= 1 && n <= 5;
  return false;
}

export function isRahangAtas(fdi: number) {
  return [1, 2, 5, 6].includes(kuadran(fdi));
}

export function isKananPasien(fdi: number) {
  return [1, 4, 5, 8].includes(kuadran(fdi));
}

export function isAnterior(fdi: number) {
  return nomorGigi(fdi) <= 3;
}

export function barisUntuk(dentisi: Dentisi) {
  if (dentisi === "PERMANEN") return BARIS.filter((b) => b.jenis === "permanen");
  if (dentisi === "SULUNG") return BARIS.filter((b) => b.jenis === "sulung");
  return BARIS;
}

export function gigiValid(fdi: number, dentisi: Dentisi) {
  if (!isFdiValid(fdi)) return false;
  if (dentisi === "PERMANEN") return !isSulung(fdi);
  if (dentisi === "SULUNG") return isSulung(fdi);
  return true;
}

export function daftarGigi(dentisi: Dentisi) {
  return barisUntuk(dentisi).flatMap((b) => [...b.kiri, ...b.kanan]);
}

export function kolom(fdi: number) {
  const n = nomorGigi(fdi);
  return isKananPasien(fdi) ? 8 - n : 7 + n;
}

export function posisiGigi(fdi: number, dentisi: Dentisi) {
  const baris = barisUntuk(dentisi).findIndex((b) => b.kiri.includes(fdi) || b.kanan.includes(fdi));
  return { baris, kolom: kolom(fdi) };
}

export function wilayahKePermukaan(fdi: number, wilayah: Wilayah): KodePermukaan {
  if (wilayah === "tengah") return "O_I";
  if (wilayah === "atas") return isRahangAtas(fdi) ? "B_L" : "L_P";
  if (wilayah === "bawah") return isRahangAtas(fdi) ? "L_P" : "B_L";
  const kananLayar = wilayah === "kanan";
  return isKananPasien(fdi) === kananLayar ? "M" : "D";
}

export function permukaanKeWilayah(fdi: number, kode: KodePermukaan): Wilayah {
  return (["atas", "bawah", "kiri", "kanan", "tengah"] as Wilayah[]).find((w) => wilayahKePermukaan(fdi, w) === kode)!;
}

export function labelPermukaan(fdi: number, kode: KodePermukaanTemuan): string {
  switch (kode) {
    case "M":
      return "Mesial";
    case "D":
      return "Distal";
    case "O_I":
      return isAnterior(fdi) ? "Insisal" : "Oklusal";
    case "B_L":
      return isAnterior(fdi) ? "Labial" : "Bukal";
    case "L_P":
      return isRahangAtas(fdi) ? "Palatal" : "Lingual";
    case "UTUH":
      return "Seluruh gigi";
  }
}

export function singkatanPermukaan(fdi: number, kode: KodePermukaanTemuan): string {
  return kode === "UTUH" ? "—" : labelPermukaan(fdi, kode).charAt(0);
}

export function dentisiDisarankan(umurTahun: number | null): Dentisi | null {
  if (umurTahun === null) return null;
  if (umurTahun < 6) return "SULUNG";
  if (umurTahun < 13) return "CAMPURAN";
  return "PERMANEN";
}

export function gigiTetangga(fdi: number, arah: "kiri" | "kanan" | "atas" | "bawah", dentisi: Dentisi): number {
  const baris = barisUntuk(dentisi);
  const { baris: b, kolom: k } = posisiGigi(fdi, dentisi);
  if (b < 0) return fdi;
  const isi = (i: number) => [...baris[i].kiri, ...baris[i].kanan];
  if (arah === "kiri" || arah === "kanan") {
    const urut = isi(b).sort((x, y) => kolom(x) - kolom(y));
    const i = urut.indexOf(fdi) + (arah === "kanan" ? 1 : -1);
    return urut[Math.max(0, Math.min(urut.length - 1, i))];
  }
  const tujuan = b + (arah === "bawah" ? 1 : -1);
  if (tujuan < 0 || tujuan >= baris.length) return fdi;
  return isi(tujuan).reduce((terdekat, g) => (Math.abs(kolom(g) - k) < Math.abs(kolom(terdekat) - k) ? g : terdekat));
}
