const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const BYTES = 15;
export const RECOVERY_LENGTH = 24;

export function buatKodePemulihan(): string {
  const bytes = new Uint8Array(BYTES);
  globalThis.crypto.getRandomValues(bytes);
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out;
}

export function normalisasiKodePemulihan(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
}

export function kodePemulihanValid(kode: string): boolean {
  const n = normalisasiKodePemulihan(kode);
  return n.length === RECOVERY_LENGTH && [...n].every((c) => ALPHABET.includes(c));
}

export function tampilkanKodePemulihan(kode: string): string {
  return (
    normalisasiKodePemulihan(kode)
      .match(/.{1,4}/g)
      ?.join("-") ?? ""
  );
}
