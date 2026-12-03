import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { open, rename, rm, stat } from "node:fs/promises";
import { Transform, type Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

export const MAGIC = Buffer.from("BDBAK1\r\n", "latin1");
const IV = 12;
const TAG = 16;
const TRAILER = 32;
const MAKS_HEADER = 64 * 1024;

export type KdfInfo = { alg: "scrypt"; salt: string; ln: number; r: number; p: number };

export type JenisBackup = "HARIAN" | "MANUAL" | "PRE_RESTORE" | "PRE_UPDATE" | "ARSIP_PRAKTIK";

export type HeaderBdbak = {
  format: "bdbak";
  formatVersion: 1;
  appVersion: string;
  schemaVersion: string;
  createdAt: string;
  instalasiId: string;
  jenis: JenisBackup;
  dekTerbungkus: string;
  dekDpapi: string;
  kdf: KdfInfo;
};

export class BdbakError extends Error {
  constructor(
    public code: "BUKAN_BACKUP" | "RUSAK" | "KUNCI_SALAH" | "VERSI",
    message: string,
  ) {
    super(message);
    this.name = "BdbakError";
  }
}

function prefix(headerBytes: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(headerBytes.length);
  return Buffer.concat([MAGIC, len, headerBytes]);
}

export async function tulisBdbak(tujuan: string, header: HeaderBdbak, dek: Buffer, sumber: Readable) {
  if (dek.length !== 32) throw new Error("Kunci data backup tidak valid");
  const awal = prefix(Buffer.from(JSON.stringify(header), "utf8"));
  const iv = randomBytes(IV);
  const cipher = createCipheriv("aes-256-gcm", dek, iv);
  cipher.setAAD(awal);
  const hash = createHash("sha256");
  const sementara = `${tujuan}.part`;
  const keluar = createWriteStream(sementara, { flags: "wx" });
  let ukuran = 0;
  const tulis = (b: Buffer) => {
    hash.update(b);
    ukuran += b.length;
    return b;
  };
  const enkripsi = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      cb(null, tulis(cipher.update(chunk)));
    },
    flush(cb) {
      const akhir = cipher.final();
      const tag = cipher.getAuthTag();
      this.push(tulis(akhir));
      this.push(tulis(tag));
      this.push(hash.digest());
      ukuran += TRAILER;
      cb();
    },
  });
  try {
    keluar.write(tulis(awal));
    keluar.write(tulis(iv));
    await pipeline(sumber, enkripsi, keluar);
    await rename(sementara, tujuan);
  } catch (err) {
    keluar.destroy();
    await rm(sementara, { force: true });
    throw err;
  }
  const checksum = await checksumBerkas(tujuan);
  return { ukuran, checksum };
}

async function checksumBerkas(berkas: string) {
  const h = createHash("sha256");
  await pipeline(createReadStream(berkas), h);
  return h.digest("hex");
}

export type InfoBdbak = { header: HeaderBdbak; headerBytes: Buffer; awalData: number; ukuran: number };

export async function bacaHeaderBdbak(berkas: string): Promise<InfoBdbak> {
  const { size } = await stat(berkas);
  if (size < MAGIC.length + 4) throw new BdbakError("BUKAN_BACKUP", "Berkas bukan backup BrinaDental.");
  const fh = await open(berkas, "r");
  try {
    const kepala = Buffer.alloc(MAGIC.length + 4);
    await fh.read(kepala, 0, kepala.length, 0);
    if (!kepala.subarray(0, MAGIC.length).equals(MAGIC))
      throw new BdbakError("BUKAN_BACKUP", "Berkas bukan backup BrinaDental.");
    const len = kepala.readUInt32BE(MAGIC.length);
    if (len === 0 || len > MAKS_HEADER) throw new BdbakError("RUSAK", "Kepala berkas backup rusak.");
    const awalData = MAGIC.length + 4 + len;
    if (size < awalData + IV + TAG + TRAILER) throw new BdbakError("RUSAK", "Berkas backup terpotong atau rusak.");
    const headerBytes = Buffer.alloc(len);
    await fh.read(headerBytes, 0, len, MAGIC.length + 4);
    let header: HeaderBdbak;
    try {
      header = JSON.parse(headerBytes.toString("utf8")) as HeaderBdbak;
    } catch {
      throw new BdbakError("RUSAK", "Kepala berkas backup rusak.");
    }
    if (header.format !== "bdbak") throw new BdbakError("BUKAN_BACKUP", "Berkas bukan backup BrinaDental.");
    if (header.formatVersion !== 1)
      throw new BdbakError("VERSI", "Format backup ini tidak dikenali versi aplikasi ini.");
    if (!header.dekTerbungkus || !header.kdf || !header.schemaVersion)
      throw new BdbakError("RUSAK", "Kepala berkas backup tidak lengkap.");
    return { header, headerBytes, awalData, ukuran: size };
  } finally {
    await fh.close();
  }
}

export async function verifikasiBdbak(berkas: string, info: InfoBdbak) {
  const h = createHash("sha256");
  await pipeline(createReadStream(berkas, { start: 0, end: info.ukuran - TRAILER - 1 }), h);
  const fh = await open(berkas, "r");
  try {
    const trailer = Buffer.alloc(TRAILER);
    await fh.read(trailer, 0, TRAILER, info.ukuran - TRAILER);
    if (!h.digest().equals(trailer)) throw new BdbakError("RUSAK", "Berkas backup rusak atau tidak lengkap.");
  } finally {
    await fh.close();
  }
}

export async function dekripsiBdbak(berkas: string, info: InfoBdbak, dek: Buffer, tujuan: string) {
  await verifikasiBdbak(berkas, info);
  const fh = await open(berkas, "r");
  const iv = Buffer.alloc(IV);
  const tag = Buffer.alloc(TAG);
  try {
    await fh.read(iv, 0, IV, info.awalData);
    await fh.read(tag, 0, TAG, info.ukuran - TRAILER - TAG);
  } finally {
    await fh.close();
  }
  const decipher = createDecipheriv("aes-256-gcm", dek, iv);
  decipher.setAAD(prefix(info.headerBytes));
  decipher.setAuthTag(tag);
  try {
    await pipeline(
      createReadStream(berkas, { start: info.awalData + IV, end: info.ukuran - TRAILER - TAG - 1 }),
      decipher,
      createWriteStream(tujuan, { flags: "w" }),
    );
  } catch {
    await rm(tujuan, { force: true });
    throw new BdbakError("KUNCI_SALAH", "Kata sandi backup tidak sesuai atau kunci tidak cocok.");
  }
}

export function turunkanKek(sandi: string, kdf: KdfInfo): Promise<Buffer> {
  if (kdf.alg !== "scrypt" || kdf.ln < 14 || kdf.ln > 20 || kdf.r > 16 || kdf.p > 4)
    return Promise.reject(new BdbakError("RUSAK", "Parameter kunci backup tidak valid."));
  const N = 2 ** kdf.ln;
  return new Promise((resolve, reject) =>
    scrypt(sandi, Buffer.from(kdf.salt, "base64url"), 32, { N, r: kdf.r, p: kdf.p, maxmem: 256 * N * kdf.r }, (e, k) =>
      e ? reject(e) : resolve(k),
    ),
  );
}

export function bukaDek(kek: Buffer, terbungkus: string): Buffer {
  const raw = Buffer.from(terbungkus, "base64");
  try {
    const d = createDecipheriv("aes-256-gcm", kek, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]);
  } catch {
    throw new BdbakError("KUNCI_SALAH", "Kata sandi backup tidak sesuai.");
  }
}
