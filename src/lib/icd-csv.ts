import { DomainError } from "./errors";

export type EntriIcd = { kode: string; nama: string };

/** Indeks kolom (mulai 0) yang dipakai sebagai kode dan nama. */
export type PemetaanKolom = { kode: number; nama: number };

export type KolomIcd = {
  jumlah: number;
  /** Judul kolom dari baris pertama, bila berkas memakai baris judul. */
  judul: string[] | null;
  kode: number;
  nama: number;
  /** Lebih dari dua kolom: dokter memastikan kolom kode dan nama. */
  perluDipilih: boolean;
  /** Beberapa baris data mentah untuk membantu memilih kolom. */
  contoh: string[][];
};

const POLA_KODE = /^[A-Z0-9][A-Z0-9.-]{1,9}$/i;
const JUDUL_KODE = /^(kode|code|icd|icd10|icdcode|icd10code|kodeicd|kodeicd10)$/;
const JUDUL_NAMA = /^(nama|name|namadiagnosis|diagnosis|deskripsi|description|display|judul|title|keterangan|uraian)$/;

const normalJudul = (s: string) => s.toLocaleLowerCase("id-ID").replace(/[\s_-]+/g, "");

/** Pemisah dari baris pertama: titik koma, tab, lalu koma (di luar tanda kutip). */
function deteksiPemisah(teks: string): string {
  const akhir = teks.search(/\r?\n/);
  const pertama = akhir < 0 ? teks : teks.slice(0, akhir);
  let kutip = false;
  const hitung: Record<string, number> = { ";": 0, "\t": 0, ",": 0 };
  for (const ch of pertama) {
    if (ch === '"') kutip = !kutip;
    else if (!kutip && ch in hitung) hitung[ch]++;
  }
  return hitung[";"] ? ";" : hitung["\t"] ? "\t" : ",";
}

/** CSV sesuai RFC 4180: kutip ganda, "" di dalam kutip, dan baris baru di dalam kutip. Baris kosong dilewati. */
export function pecahCsv(teks: string): { baris: string[][]; nomor: number[] } {
  const isi = teks.replace(/^﻿/, "");
  const pemisah = deteksiPemisah(isi.replace(/^\s*\n/, ""));
  const baris: string[][] = [];
  const nomor: number[] = [];
  let kolom: string[] = [];
  let nilai = "";
  let dikutip = false;
  let dalamKutip = false;
  let n = 1;
  let mulai = 1;
  const tutupKolom = () => {
    kolom.push(dikutip ? nilai : nilai.trim());
    nilai = "";
    dikutip = false;
  };
  const tutupBaris = () => {
    tutupKolom();
    if (kolom.some((k) => k !== "")) {
      baris.push(kolom);
      nomor.push(mulai);
    }
    kolom = [];
  };
  for (let i = 0; i < isi.length; i++) {
    const ch = isi[i];
    if (dalamKutip) {
      if (ch === '"') {
        if (isi[i + 1] === '"') {
          nilai += '"';
          i++;
        } else dalamKutip = false;
      } else {
        if (ch === "\n") n++;
        nilai += ch;
      }
      continue;
    }
    if (ch === '"' && nilai.trim() === "") {
      nilai = "";
      dikutip = true;
      dalamKutip = true;
    } else if (ch === pemisah) tutupKolom();
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && isi[i + 1] === "\n") i++;
      tutupBaris();
      n++;
      mulai = n;
    } else if (dikutip) {
      // Teks setelah kutip penutup, misalnya "abc"x: tidak lazim, tetap disimpan apa adanya.
      if (ch.trim()) nilai += ch;
    } else nilai += ch;
  }
  if (dalamKutip) throw new DomainError("VALIDASI", `Tanda kutip pada baris ${mulai} tidak ditutup.`);
  tutupBaris();
  return { baris, nomor };
}

function tebakPemetaan(data: string[][], judul: string[] | null, jumlah: number): PemetaanKolom {
  if (judul) {
    const kode = judul.findIndex((j) => JUDUL_KODE.test(normalJudul(j)));
    const nama = judul.findIndex((j, i) => i !== kode && JUDUL_NAMA.test(normalJudul(j)));
    if (kode >= 0 && nama >= 0) return { kode, nama };
  }
  if (jumlah === 2) return { kode: 0, nama: 1 };
  const sampel = data.slice(0, 200);
  const semuaKode = (i: number) => sampel.every((b) => POLA_KODE.test(b[i] ?? ""));
  const kode = Array.from({ length: jumlah }, (_, i) => i).find(semuaKode) ?? 0;
  // Nama: kolom lain dengan teks terpanjang dan paling bervariasi (bukan kolom versi atau kategori).
  let nama = kode === 0 ? 1 : 0;
  let terbaik = -1;
  for (let i = 0; i < jumlah; i++) {
    if (i === kode) continue;
    const nilai = sampel.map((b) => b[i] ?? "");
    const ragam = new Set(nilai).size / Math.max(1, nilai.length);
    const rata = nilai.reduce((a, v) => a + v.length, 0) / Math.max(1, nilai.length);
    const skor = rata * ragam;
    if (skor > terbaik) {
      terbaik = skor;
      nama = i;
    }
  }
  return { kode, nama };
}

/**
 * Membaca daftar diagnosis dari CSV. Berkas dua kolom dibaca sebagai kode dan nama; berkas dengan
 * kolom tambahan memakai pemetaan dari baris judul atau tebakan, yang dapat diganti dokter lewat
 * `pemetaan`. Kolom lain diabaikan dan tidak pernah digabungkan ke nama.
 */
export function bacaIcdCsv(teks: string, pemetaan?: PemetaanKolom | null): { entri: EntriIcd[]; kolom: KolomIcd } {
  const { baris, nomor } = pecahCsv(teks);
  if (baris.length === 0) throw new DomainError("VALIDASI", "Berkas tidak berisi kode.");
  const adaJudul = baris[0].some((k) => JUDUL_KODE.test(normalJudul(k)));
  const judul = adaJudul ? baris[0] : null;
  const data = adaJudul ? baris.slice(1) : baris;
  const nomorData = adaJudul ? nomor.slice(1) : nomor;
  if (data.length === 0) throw new DomainError("VALIDASI", "Berkas tidak berisi kode.");
  const jumlah = baris[0].length;
  if (jumlah < 2) throw new DomainError("VALIDASI", `Baris ${nomor[0]} tidak memiliki pemisah antara kode dan nama.`);
  for (const [i, b] of data.entries()) {
    if (b.length !== jumlah)
      throw new DomainError(
        "VALIDASI",
        `Baris ${nomorData[i]} berisi ${b.length} kolom, sedangkan baris pertama ${jumlah} kolom. ` +
          "Beri tanda kutip pada nama yang mengandung pemisah.",
      );
  }
  const peta = pemetaan ?? tebakPemetaan(data, judul, jumlah);
  if (
    !Number.isInteger(peta.kode) ||
    !Number.isInteger(peta.nama) ||
    peta.kode === peta.nama ||
    Math.min(peta.kode, peta.nama) < 0 ||
    Math.max(peta.kode, peta.nama) >= jumlah
  )
    throw new DomainError("VALIDASI", "Pilih dua kolom berbeda untuk kode dan nama.");

  const entri: EntriIcd[] = [];
  const lihat = new Set<string>();
  for (const [i, b] of data.entries()) {
    const kode = b[peta.kode];
    const nama = b[peta.nama];
    if (!POLA_KODE.test(kode) || !nama || nama.length > 500)
      throw new DomainError("VALIDASI", `Baris ${nomorData[i]} tidak valid: ${b.join(" | ").slice(0, 80)}`);
    const k = kode.toUpperCase();
    if (lihat.has(k)) throw new DomainError("VALIDASI", `Kode ${k} muncul lebih dari sekali.`);
    lihat.add(k);
    entri.push({ kode: k, nama });
  }
  return {
    entri,
    kolom: { jumlah, judul, kode: peta.kode, nama: peta.nama, perluDipilih: jumlah > 2, contoh: data.slice(0, 3) },
  };
}
