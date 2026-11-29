import { randomInt } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";

const DEPAN = [
  "Adi",
  "Ayu",
  "Bagus",
  "Bunga",
  "Citra",
  "Dewi",
  "Dimas",
  "Eka",
  "Fajar",
  "Gita",
  "Hadi",
  "Indah",
  "Joko",
  "Kartika",
  "Lestari",
  "Made",
  "Nanda",
  "Putri",
  "Rizky",
  "Sari",
  "Tegar",
  "Utami",
  "Wahyu",
  "Yoga",
];
const BELAKANG = [
  "Pratama",
  "Saputra",
  "Wijaya",
  "Lestari",
  "Hidayat",
  "Kusuma",
  "Santoso",
  "Rahmawati",
  "Nugroho",
  "Permata",
  "Setiawan",
  "Anggraini",
  "Purnomo",
  "Maharani",
];
const KOTA = ["Bandung", "Bogor", "Cirebon", "Garut", "Jakarta", "Sukabumi", "Tasikmalaya", "Yogyakarta"];
const PEKERJAAN = ["Pelajar", "Mahasiswa", "Karyawan swasta", "Wiraswasta", "Guru", "Ibu rumah tangga", "Pensiunan"];
const AGAMA = ["Islam", "Kristen", "Katolik", "Hindu", "Buddha", "Konghucu"];
const ALERGI = [
  "Penisilin (ruam kulit)",
  "Lateks (gatal)",
  "Amoksisilin (sesak ringan)",
  "Anestesi lokal golongan ester (bengkak)",
];

const pilih = (a) => a[randomInt(a.length)];

function tanggalLahirAcak() {
  const awal = Date.UTC(1940, 0, 1);
  const akhir = Date.UTC(2023, 11, 31);
  return new Date(awal + randomInt(Math.floor((akhir - awal) / 86_400_000)) * 86_400_000).toISOString().slice(0, 10);
}

export async function seedPasien(client, jumlah) {
  await client.query("BEGIN");
  try {
    const f = (
      await client.query("SELECT prefix, panjang_angka, nomor_berikutnya FROM format_rm WHERE id = 1 FOR UPDATE")
    ).rows[0];
    if (!f) throw new Error("Format nomor RM belum ada. Selesaikan setup aplikasi terlebih dahulu.");
    const jenis = (await client.query("SELECT id FROM master_jenis_pasien WHERE nama = 'Umum'")).rows[0];
    let n = f.nomor_berikutnya;
    const dibuat = [];
    for (let i = 0; i < jumlah; i++) {
      let nomorRm;
      for (;;) {
        nomorRm = `${f.prefix}${String(n).padStart(f.panjang_angka, "0")}`;
        n++;
        const ada = await client.query("SELECT 1 FROM pasien WHERE nomor_rm = $1", [nomorRm]);
        if (ada.rowCount === 0) break;
      }
      const alergiAda = randomInt(10) === 0;
      const alergiStatus = alergiAda ? "ADA" : pilih(["BELUM_DIKETAHUI", "TIDAK_ADA_DILAPORKAN"]);
      const nama = `${pilih(DEPAN)} ${pilih(BELAKANG)}`;
      const r = await client.query(
        `INSERT INTO pasien (id, nomor_rm, nama, tempat_lahir, tanggal_lahir, jenis_kelamin, nik, alamat, agama, pekerjaan,
           jenis_pasien_id, alergi_status, alergi, riwayat_penyakit_status, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'BELUM_DIKETAHUI', now())
         RETURNING id`,
        [
          nomorRm,
          nama,
          pilih(KOTA),
          tanggalLahirAcak(),
          pilih(["L", "P"]),
          `99${String(randomInt(10 ** 7)).padStart(7, "0")}${String(randomInt(10 ** 7)).padStart(7, "0")}`,
          `Jalan Sintetis No. ${randomInt(1, 200)}, ${pilih(KOTA)}`,
          pilih(AGAMA),
          pilih(PEKERJAAN),
          jenis.id,
          alergiStatus,
          alergiAda ? pilih(ALERGI) : null,
        ],
      );
      dibuat.push({ id: r.rows[0].id, nomorRm, nama });
    }
    await client.query("UPDATE format_rm SET nomor_berikutnya = $1, updated_at = now() WHERE id = 1", [n]);
    await client.query("COMMIT");
    return dibuat;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.argv.find((a) => a.startsWith("--url="))?.slice(6);
  const jumlah = Number(process.argv.find((a) => a.startsWith("--jumlah="))?.slice(9) ?? 200);
  if (!url) {
    console.error("Gunakan: node scripts/seed-pasien.mjs --url=<database development> [--jumlah=200]");
    console.error("Hanya untuk database development/test. Data yang dibuat adalah data sintetis (NIK berawalan 99).");
    process.exit(1);
  }
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const hasil = await seedPasien(client, jumlah);
    console.log(`${hasil.length} pasien sintetis dibuat (${hasil[0]?.nomorRm} … ${hasil.at(-1)?.nomorRm})`);
  } finally {
    await client.end();
  }
}
