import { DomainError } from "./errors";
import { parseRupiah } from "./format";
import { pecahCsv } from "./icd-csv";
import { NOMINAL_MAKS } from "./schemas/pembayaran";

export type BarisTindakanCsv = { nomor: number; kode: string | null; nama: string; tarif: bigint | null };
export type GalatTindakanCsv = { nomor: number; pesan: string };

export const MAKS_BARIS_TINDAKAN = 2000;
// Di bawah batas isi Server Action bawaan Next (1 MB).
export const MAKS_BERKAS_TINDAKAN = 512 * 1024;

const POLA_KODE = /^[A-Z0-9][A-Z0-9.-]*$/;
const JUDUL_KODE = /^(kode|code|kodetindakan|icd9|icd9cm|kodeicd9|kodeicd9cm)$/;
const JUDUL_NAMA = /^(nama|name|tindakan|namatindakan|deskripsi|description|uraian|keterangan)$/;
const JUDUL_TARIF = /^(tarif|tarifrp|harga|hargarp|biaya|biayarp|price)$/;

const normalJudul = (s: string) => s.toLocaleLowerCase("id-ID").replace(/[\s_().-]+/g, "");
/** Nama dibandingkan tanpa membedakan huruf besar dan spasi ganda, sama seperti aturan nama unik di database. */
export const kunciNamaTindakan = (nama: string) => nama.trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");

/**
 * Membaca daftar tindakan dari CSV. Kolom dikenali dari baris judul (kode, nama, tarif); tanpa judul,
 * urutannya kode, nama, tarif, dan berkas satu kolom dibaca sebagai nama saja. Kode dan tarif boleh kosong.
 * Baris yang tidak valid dilaporkan per nomor baris tanpa menggagalkan baris lain.
 */
export function bacaTindakanCsv(teks: string): { baris: BarisTindakanCsv[]; galat: GalatTindakanCsv[] } {
  const { baris: mentah, nomor } = pecahCsv(teks);
  if (mentah.length === 0) throw new DomainError("VALIDASI", "Berkas tidak berisi tindakan.");

  const judul = mentah[0].map(normalJudul);
  const adaJudul = judul.some((j) => JUDUL_NAMA.test(j));
  let kolom: { kode: number; nama: number; tarif: number };
  if (adaJudul) {
    kolom = {
      kode: judul.findIndex((j) => JUDUL_KODE.test(j)),
      nama: judul.findIndex((j) => JUDUL_NAMA.test(j)),
      tarif: judul.findIndex((j) => JUDUL_TARIF.test(j)),
    };
  } else if (mentah[0].length === 1) kolom = { kode: -1, nama: 0, tarif: -1 };
  else kolom = { kode: 0, nama: 1, tarif: 2 };

  const data = adaJudul ? mentah.slice(1) : mentah;
  const nomorData = adaJudul ? nomor.slice(1) : nomor;
  if (data.length === 0) throw new DomainError("VALIDASI", "Berkas tidak berisi tindakan.");
  if (data.length > MAKS_BARIS_TINDAKAN)
    throw new DomainError("VALIDASI", `Berkas berisi lebih dari ${MAKS_BARIS_TINDAKAN} tindakan.`);

  const baris: BarisTindakanCsv[] = [];
  const galat: GalatTindakanCsv[] = [];
  const terlihat = new Map<string, number>();
  const ambil = (b: string[], i: number) => (i >= 0 ? (b[i] ?? "").trim() : "");
  for (const [i, b] of data.entries()) {
    const n = nomorData[i];
    const nama = ambil(b, kolom.nama).replace(/\s+/g, " ");
    const kode = ambil(b, kolom.kode).toUpperCase() || null;
    const tarifTeks = ambil(b, kolom.tarif);
    if (!nama) {
      galat.push({ nomor: n, pesan: "Nama tindakan kosong" });
      continue;
    }
    if (nama.length > 200) {
      galat.push({ nomor: n, pesan: "Nama tindakan lebih dari 200 karakter" });
      continue;
    }
    if (kode && (kode.length > 20 || !POLA_KODE.test(kode))) {
      galat.push({ nomor: n, pesan: `Kode "${kode}" hanya boleh huruf, angka, titik, atau tanda hubung` });
      continue;
    }
    const tarif = tarifTeks ? parseRupiah(tarifTeks) : null;
    if (tarifTeks && (tarif === null || tarif > BigInt(NOMINAL_MAKS))) {
      galat.push({ nomor: n, pesan: `Tarif "${tarifTeks}" bukan angka rupiah tanpa desimal` });
      continue;
    }
    const kunci = kunciNamaTindakan(nama);
    const sebelumnya = terlihat.get(kunci);
    if (sebelumnya !== undefined) {
      galat.push({ nomor: n, pesan: `Nama sama dengan baris ${sebelumnya}` });
      continue;
    }
    terlihat.set(kunci, n);
    baris.push({ nomor: n, kode, nama, tarif });
  }
  return { baris, galat };
}
