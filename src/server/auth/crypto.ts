import "server-only";
import { createCipheriv, createDecipheriv, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

type ScryptParams = { ln: number; r: number; p: number };

const PARAMS: ScryptParams = { ln: 17, r: 8, p: 1 };
const KEY_LEN = 32;

function derive(secret: string, salt: Buffer, p: ScryptParams, keyLen = KEY_LEN): Promise<Buffer> {
  const N = 2 ** p.ln;
  return new Promise((resolve, reject) => {
    scrypt(secret, salt, keyLen, { N, r: p.r, p: p.p, maxmem: 256 * N * p.r }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

export async function hashRahasia(secret: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(secret, salt, PARAMS);
  return `$scrypt$ln=${PARAMS.ln},r=${PARAMS.r},p=${PARAMS.p}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function cocokRahasia(phc: string, secret: string): Promise<boolean> {
  const m = /^\$scrypt\$ln=(\d+),r=(\d+),p=(\d+)\$([\w-]+)\$([\w-]+)$/.exec(phc);
  if (!m) return false;
  const p = { ln: Number(m[1]), r: Number(m[2]), p: Number(m[3]) };
  if (p.ln < 14 || p.ln > 20 || p.r > 16 || p.p > 4) return false;
  const expected = Buffer.from(m[5], "base64url");
  const key = await derive(secret, Buffer.from(m[4], "base64url"), p, expected.length);
  return key.length === expected.length && timingSafeEqual(key, expected);
}

export type KdfInfo = { alg: "scrypt"; salt: string; ln: number; r: number; p: number };

export async function turunkanKek(password: string, kdf?: KdfInfo): Promise<{ kek: Buffer; kdf: KdfInfo }> {
  const info: KdfInfo = kdf ?? { alg: "scrypt", salt: randomBytes(16).toString("base64url"), ...PARAMS };
  const kek = await derive(password, Buffer.from(info.salt, "base64url"), { ln: info.ln, r: info.r, p: info.p });
  return { kek, kdf: info };
}

export function bungkus(key: Buffer, data: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64");
}

export function buka(key: Buffer, wrapped: string): Buffer {
  const raw = Buffer.from(wrapped, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
}
