const angka = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

export function formatRupiah(nilai: number | bigint): string {
  const n = typeof nilai === "bigint" ? nilai : BigInt(Math.trunc(nilai));
  const negatif = n < BigInt(0);
  const abs = negatif ? -n : n;
  return `${negatif ? "-" : ""}Rp${angka.format(abs)}`;
}

export function parseRupiah(input: string): bigint | null {
  const s = input.trim().replace(/^rp\s*/i, "");
  if (!s) return null;
  if (!/^\d{1,3}(\.\d{3})*$|^\d+$/.test(s)) return null;
  return BigInt(s.replace(/\./g, ""));
}

export function formatAngka(nilai: number | bigint): string {
  return angka.format(nilai);
}

export function inisial(nama: string): string {
  const bersih = nama
    .replace(/^(drg|dr|prof|hj|h)\.?\s+/i, "")
    .replace(/,.*$/, "")
    .trim();
  const kata = bersih.split(/\s+/).filter(Boolean);
  if (kata.length === 0) return "?";
  const huruf = kata.length === 1 ? kata[0].slice(0, 2) : kata[0][0] + kata[kata.length - 1][0];
  return huruf.toUpperCase();
}
