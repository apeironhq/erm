import { createCipheriv, randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm, truncate, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bacaHeaderBdbak,
  BdbakError,
  bukaDek,
  dekripsiBdbak,
  tulisBdbak,
  turunkanKek,
  type HeaderBdbak,
  type KdfInfo,
} from "../../electron/services/bdbak";

let dir: string;
const dek = randomBytes(32);
const kdf: KdfInfo = { alg: "scrypt", salt: randomBytes(16).toString("base64url"), ln: 14, r: 8, p: 1 };
let header: HeaderBdbak;
const isi = Buffer.concat([Buffer.from("PGDMP"), randomBytes(300_000)]);

function bungkus(kek: Buffer, data: Buffer) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", kek, iv);
  const ct = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}

async function kode(p: Promise<unknown>) {
  try {
    await p;
    return "lolos";
  } catch (err) {
    return err instanceof BdbakError ? err.code : String(err);
  }
}

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "bd-bdbak-"));
  const kek = await turunkanKek("Sandi-Backup-Uji", kdf);
  header = {
    format: "bdbak",
    formatVersion: 1,
    appVersion: "0.0.1",
    schemaVersion: "20261129152728_backup",
    createdAt: new Date().toISOString(),
    instalasiId: "instalasi-uji",
    jenis: "MANUAL",
    dekTerbungkus: bungkus(kek, dek),
    dekDpapi: "",
    kdf,
  };
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("format .bdbak", () => {
  it("menulis lalu memulihkan isi yang sama, dan kepala dapat dibaca tanpa kunci", async () => {
    const berkas = path.join(dir, "a.bdbak");
    const r = await tulisBdbak(berkas, header, dek, Readable.from([isi.subarray(0, 1000), isi.subarray(1000)]));
    expect(r.checksum).toMatch(/^[0-9a-f]{64}$/);
    const info = await bacaHeaderBdbak(berkas);
    expect(info.header).toEqual(header);
    expect(info.ukuran).toBe(r.ukuran);
    const keluar = path.join(dir, "a.dump");
    await dekripsiBdbak(berkas, info, dek, keluar);
    expect((await readFile(keluar)).equals(isi)).toBe(true);
    expect((await readFile(berkas)).includes(isi.subarray(5, 200))).toBe(false);
  });

  it("kunci dibuka dengan kata sandi backup, sandi salah ditolak", async () => {
    expect(bukaDek(await turunkanKek("Sandi-Backup-Uji", kdf), header.dekTerbungkus).equals(dek)).toBe(true);
    expect(() => bukaDek(randomBytes(32), header.dekTerbungkus)).toThrow(BdbakError);
  });

  it("kunci salah, berkas terpotong, isi diubah, dan kepala diubah ditolak", async () => {
    const asal = path.join(dir, "b.bdbak");
    await tulisBdbak(asal, header, dek, Readable.from([isi]));
    const info = await bacaHeaderBdbak(asal);
    expect(await kode(dekripsiBdbak(asal, info, randomBytes(32), path.join(dir, "x")))).toBe("KUNCI_SALAH");

    const potong = path.join(dir, "potong.bdbak");
    await writeFile(potong, await readFile(asal));
    await truncate(potong, info.ukuran - 5000);
    expect(await kode(bacaHeaderBdbak(potong).then((i) => dekripsiBdbak(potong, i, dek, path.join(dir, "y"))))).toBe(
      "RUSAK",
    );

    const ubah = path.join(dir, "ubah.bdbak");
    const buf = await readFile(asal);
    buf[info.awalData + 100] ^= 0xff;
    await writeFile(ubah, buf);
    expect(await kode(dekripsiBdbak(ubah, await bacaHeaderBdbak(ubah), dek, path.join(dir, "z")))).toBe("RUSAK");

    const kepala = path.join(dir, "kepala.bdbak");
    const buf2 = await readFile(asal);
    const posisi = buf2.indexOf(Buffer.from("MANUAL"));
    buf2.write("HARIAN", posisi, "latin1");
    const { createHash } = await import("node:crypto");
    createHash("sha256")
      .update(buf2.subarray(0, buf2.length - 32))
      .digest()
      .copy(buf2, buf2.length - 32);
    await writeFile(kepala, buf2);
    const infoKepala = await bacaHeaderBdbak(kepala);
    expect(infoKepala.header.jenis).toBe("HARIAN");
    expect(await kode(dekripsiBdbak(kepala, infoKepala, dek, path.join(dir, "w")))).toBe("KUNCI_SALAH");
  });

  it("berkas lain bukan backup", async () => {
    const lain = path.join(dir, "lain.bdbak");
    await writeFile(lain, "bukan backup sama sekali");
    expect(await kode(bacaHeaderBdbak(lain))).toBe("BUKAN_BACKUP");
  });
});
