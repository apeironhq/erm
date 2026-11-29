export const ZONA_PRAKTIK = {
  "Asia/Jakarta": "WIB",
  "Asia/Makassar": "WITA",
  "Asia/Jayapura": "WIT",
} as const;

export type ZonaPraktik = keyof typeof ZONA_PRAKTIK;

export const ZONA_DEFAULT: ZonaPraktik = "Asia/Jakarta";

export function isZonaPraktik(v: unknown): v is ZonaPraktik {
  return typeof v === "string" && v in ZONA_PRAKTIK;
}

function parts(date: Date, tz: ZonaPraktik) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const map = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return { y: Number(map.year), m: Number(map.month), d: Number(map.day), h: map.hour, min: map.minute };
}

export function tanggalKey(date: Date, tz: ZonaPraktik): string {
  const p = parts(date, tz);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

export function formatTanggal(date: Date, tz: ZonaPraktik, gaya: "panjang" | "pendek" = "panjang"): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: tz,
    day: "numeric",
    month: gaya === "panjang" ? "long" : "short",
    year: "numeric",
  }).format(date);
}

export function formatHariTanggal(date: Date, tz: ZonaPraktik): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: tz,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function formatJam(date: Date, tz: ZonaPraktik): string {
  const p = parts(date, tz);
  return `${p.h}.${p.min} ${ZONA_PRAKTIK[tz]}`;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isTanggalValid(iso: string): boolean {
  const m = ISO_DATE.exec(iso);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function formatTanggalIso(iso: string, gaya: "panjang" | "pendek" = "panjang"): string {
  if (!isTanggalValid(iso)) return iso;
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    day: "numeric",
    month: gaya === "panjang" ? "long" : "short",
    year: "numeric",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function parseTanggalInput(input: string): string | null {
  const s = input.trim();
  if (ISO_DATE.test(s)) return isTanggalValid(s) ? s : null;
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return isTanggalValid(iso) ? iso : null;
}

export function toInputTanggal(iso: string): string {
  if (!isTanggalValid(iso)) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export type Umur = { tahun: number; bulan: number };

export function hitungUmur(tanggalLahir: string, pada: Date, tz: ZonaPraktik): Umur | null {
  if (!isTanggalValid(tanggalLahir)) return null;
  const [ly, lm, ld] = tanggalLahir.split("-").map(Number);
  const p = parts(pada, tz);
  let bulanTotal = (p.y - ly) * 12 + (p.m - lm);
  if (p.d < ld) bulanTotal -= 1;
  if (bulanTotal < 0) return null;
  return { tahun: Math.floor(bulanTotal / 12), bulan: bulanTotal % 12 };
}

export function formatUmur(umur: Umur | null): string {
  if (!umur) return "—";
  if (umur.tahun === 0) return `${umur.bulan} bulan`;
  return umur.bulan ? `${umur.tahun} tahun ${umur.bulan} bulan` : `${umur.tahun} tahun`;
}

const OFFSET_JAM: Record<ZonaPraktik, number> = { "Asia/Jakarta": 7, "Asia/Makassar": 8, "Asia/Jayapura": 9 };

export function keIsoZona(tanggal: string, jam: string, tz: ZonaPraktik): string | null {
  if (!isTanggalValid(tanggal) || !/^\d{2}:\d{2}$/.test(jam)) return null;
  const [h, m] = jam.split(":").map(Number);
  if (h > 23 || m > 59) return null;
  return new Date(Date.parse(`${tanggal}T${jam}:00Z`) - OFFSET_JAM[tz] * 3_600_000).toISOString();
}

export function pecahZona(date: Date, tz: ZonaPraktik) {
  const p = parts(date, tz);
  return { tanggal: tanggalKey(date, tz), jam: `${p.h}:${p.min}` };
}

export function awalHari(tanggal: string, tz: ZonaPraktik) {
  return new Date(Date.parse(`${tanggal}T00:00:00Z`) - OFFSET_JAM[tz] * 3_600_000);
}

export function parseJamInput(input: string): string | null {
  const m = /^(\d{1,2})[.:](\d{2})$/.exec(input.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

export function addHari(tanggal: string, hari: number): string {
  return new Date(Date.parse(`${tanggal}T00:00:00Z`) + hari * 86_400_000).toISOString().slice(0, 10);
}
