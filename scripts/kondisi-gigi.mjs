import { fileURLToPath } from "node:url";
import pg from "pg";

export const KONDISI_SINTETIS = [
  {
    kode: "SIN-P1",
    nama: "Kondisi permukaan sintetis A (data uji)",
    cakupan: "PERMUKAAN",
    simbol: "isi",
    warna: "merah",
    singkatan: "A",
  },
  {
    kode: "SIN-P2",
    nama: "Kondisi permukaan sintetis B (data uji)",
    cakupan: "PERMUKAAN",
    simbol: "arsir",
    warna: "biru",
    singkatan: "B",
  },
  {
    kode: "SIN-P3",
    nama: "Kondisi permukaan sintetis C (data uji)",
    cakupan: "PERMUKAAN",
    simbol: "titik",
    warna: "hijau",
    singkatan: "C",
  },
  {
    kode: "SIN-G1",
    nama: "Kondisi gigi sintetis D (data uji)",
    cakupan: "GIGI",
    simbol: "silang",
    warna: "netral",
    singkatan: "D",
  },
  {
    kode: "SIN-G2",
    nama: "Kondisi gigi sintetis E (data uji)",
    cakupan: "GIGI",
    simbol: "lingkaran",
    warna: "kuning",
    singkatan: "E",
  },
];

export async function seedKondisiSintetis(client) {
  let urutan = 0;
  for (const k of KONDISI_SINTETIS) {
    await client.query(
      `INSERT INTO master_kondisi_gigi (kode, nama, cakupan, simbol, warna, singkatan, urutan, aktif, sintetis, kamus_versi)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true, true, 'uji') ON CONFLICT (kode) DO NOTHING`,
      [k.kode, k.nama, k.cakupan, k.simbol, k.warna, k.singkatan, urutan++],
    );
  }
  return KONDISI_SINTETIS.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.argv.find((a) => a.startsWith("--url="))?.slice(6);
  if (!url || !process.argv.includes("--sintetis")) {
    console.error("Gunakan: node scripts/kondisi-gigi.mjs --url=<database development> --sintetis");
    console.error("Kamus kondisi produksi diisi setelah disetujui dokter, bukan dengan skrip ini.");
    process.exit(1);
  }
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    console.log(`${await seedKondisiSintetis(client)} kondisi sintetis tersedia`);
  } finally {
    await client.end();
  }
}
