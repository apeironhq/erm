import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";

const AREA = ["gigi anterior", "gigi posterior", "gingiva", "jaringan periapikal", "mukosa mulut", "sendi rahang"];
const KONDISI = ["peradangan", "kerusakan jaringan keras", "kelainan bentuk", "nyeri", "pembengkakan", "infeksi"];

export function entriSintetis() {
  const out = [];
  let n = 1;
  for (const area of AREA) {
    for (const kondisi of KONDISI) {
      out.push({
        kode: `SIN.${String(n).padStart(3, "0")}`,
        nama: `Kondisi sintetis: ${kondisi} pada ${area} (data uji)`,
      });
      n++;
    }
  }
  return out;
}

export function parseCsv(teks) {
  const entri = [];
  for (const [i, baris] of teks.split(/\r?\n/).entries()) {
    const b = baris.trim();
    if (!b) continue;
    const pemisah = b.includes(";") ? ";" : b.includes("\t") ? "\t" : ",";
    const idx = b.indexOf(pemisah);
    if (idx < 1) throw new Error(`Baris ${i + 1} tidak memiliki pemisah kode dan nama`);
    const kode = b.slice(0, idx).trim().replace(/^"|"$/g, "");
    const nama = b
      .slice(idx + 1)
      .trim()
      .replace(/^"|"$/g, "");
    if (i === 0 && /^kode$/i.test(kode)) continue;
    if (!/^[A-Z0-9][A-Z0-9.\-]{1,9}$/i.test(kode) || !nama)
      throw new Error(`Baris ${i + 1} tidak valid: ${b.slice(0, 60)}`);
    entri.push({ kode: kode.toUpperCase(), nama });
  }
  const unik = new Set(entri.map((e) => e.kode));
  if (unik.size !== entri.length) throw new Error("Terdapat kode ganda dalam berkas");
  if (entri.length === 0) throw new Error("Berkas tidak berisi kode");
  return entri;
}

export async function importIcd10(client, { nama, versi, entri, sintetis }) {
  const checksum = createHash("sha256")
    .update(entri.map((e) => `${e.kode}\t${e.nama}`).join("\n"))
    .digest("hex");
  await client.query("BEGIN");
  try {
    const sumber = (
      await client.query(
        `INSERT INTO icd10_sumber (nama, versi, checksum, jumlah_kode, sintetis, aktif) VALUES ($1, $2, $3, $4, $5, true) RETURNING id`,
        [nama, versi, checksum, entri.length, sintetis],
      )
    ).rows[0].id;
    for (let i = 0; i < entri.length; i += 500) {
      const potong = entri.slice(i, i + 500);
      const nilai = potong.map((_, j) => `($1, $${j * 2 + 2}, $${j * 2 + 3})`).join(", ");
      await client.query(`INSERT INTO icd10 (sumber_id, kode, nama) VALUES ${nilai}`, [
        sumber,
        ...potong.flatMap((e) => [e.kode, e.nama]),
      ]);
    }
    await client.query(`UPDATE icd10_sumber SET aktif = false WHERE id <> $1`, [sumber]);
    await client.query("COMMIT");
    return { sumber, jumlah: entri.length, checksum };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
  const url = arg("url");
  const sintetis = process.argv.includes("--sintetis");
  const file = arg("file");
  if (!url || (!sintetis && !file)) {
    console.error(
      "Gunakan: node scripts/icd10.mjs --url=<database> (--sintetis | --file=<csv> --nama=<sumber> --versi=<versi>)",
    );
    process.exit(1);
  }
  const entri = sintetis ? entriSintetis() : parseCsv(await readFile(file, "utf8"));
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const r = await importIcd10(client, {
      nama: sintetis ? "Data sintetis (bukan ICD-10 resmi)" : (arg("nama") ?? "ICD-10"),
      versi: sintetis ? "uji" : (arg("versi") ?? "tidak diketahui"),
      entri,
      sintetis,
    });
    console.log(`${r.jumlah} kode diimpor ke sumber #${r.sumber} (checksum ${r.checksum.slice(0, 12)}…)`);
  } finally {
    await client.end();
  }
}
