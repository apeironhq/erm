import { fileURLToPath } from "node:url";
import pg from "pg";

export const TINDAKAN_SINTETIS = [
  { nama: "Tindakan sintetis A (data uji)", kode: "SIN.01", consent: true },
  { nama: "Tindakan sintetis B (data uji)", kode: null, consent: false },
  { nama: "Tindakan sintetis C (data uji)", kode: "SIN.03", consent: true },
];

export async function seedTindakanSintetis(client) {
  let urutan = 0;
  for (const t of TINDAKAN_SINTETIS) {
    await client.query(
      `INSERT INTO master_tindakan (nama, kode_icd9cm, memerlukan_consent, aktif, sintetis, urutan, updated_at)
       VALUES ($1, $2, $3, true, true, $4, now()) ON CONFLICT (lower(btrim(nama))) DO NOTHING`,
      [t.nama, t.kode, t.consent, urutan++],
    );
  }
  return TINDAKAN_SINTETIS.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.argv.find((a) => a.startsWith("--url="))?.slice(6);
  if (!url || !process.argv.includes("--sintetis")) {
    console.error("Gunakan: node scripts/tindakan.mjs --url=<database development> --sintetis");
    console.error("Master tindakan produksi diisi dokter di Data Master, bukan dengan skrip ini.");
    process.exit(1);
  }
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    console.log(`${await seedTindakanSintetis(client)} tindakan sintetis tersedia`);
  } finally {
    await client.end();
  }
}
