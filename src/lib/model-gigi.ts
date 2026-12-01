import { isFdiValid, isKananPasien, isRahangAtas, isSulung, nomorGigi } from "./odontogram";

const JENIS_PERMANEN: Record<number, string> = {
  1: "Insisivus sentral",
  2: "Insisivus lateral",
  3: "Kaninus",
  4: "Premolar pertama",
  5: "Premolar kedua",
  6: "Molar pertama",
  7: "Molar kedua",
  8: "Molar ketiga",
};

export type InfoGigi = { fdi: number; jenis: string; posisi: string };

export function fdiDariNama(nama: string): number | null {
  const m = /^gigi_(\d{2})$/.exec(nama);
  if (!m) return null;
  const fdi = Number(m[1]);
  return isFdiValid(fdi) && !isSulung(fdi) ? fdi : null;
}

const JENIS_SULUNG: Record<number, string> = {
  1: "Insisivus sentral sulung",
  2: "Insisivus lateral sulung",
  3: "Kaninus sulung",
  4: "Molar pertama sulung",
  5: "Molar kedua sulung",
};

export function infoGigi(fdi: number): InfoGigi {
  return {
    fdi,
    jenis: (isSulung(fdi) ? JENIS_SULUNG : JENIS_PERMANEN)[nomorGigi(fdi)] ?? "Gigi",
    posisi: `${isKananPasien(fdi) ? "kanan" : "kiri"} ${isRahangAtas(fdi) ? "atas" : "bawah"}`,
  };
}

export type Rahang = "keduanya" | "atas" | "bawah";

export function tampilDiRahang(nama: string, rahang: Rahang) {
  if (rahang === "keduanya") return true;
  if (nama === "gusi_atas") return rahang === "atas";
  if (nama === "gusi_bawah") return rahang === "bawah";
  const fdi = fdiDariNama(nama);
  if (fdi === null) return true;
  return isRahangAtas(fdi) === (rahang === "atas");
}

export const SUDUT_KAMERA = {
  depan: [0, 0.08, 1],
  serong: [0.72, 0.22, 0.66],
  samping: [1, 0.06, 0.02],
  oklusal: [0, 1, 0.12],
} as const;

export type SudutKamera = keyof typeof SUDUT_KAMERA;
