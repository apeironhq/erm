import "server-only";
import { ALAMAT, SISTEM, type Lingkungan } from "@/lib/satusehat";

export type Kredensial = { environment: Lingkungan; clientId: string; clientSecret: string };

export class GalatSatusehat extends Error {
  constructor(
    public jenis: "SEMENTARA" | "DITOLAK" | "KREDENSIAL",
    message: string,
    public status?: number,
  ) {
    super(message);
    this.name = "GalatSatusehat";
  }
}

const BATAS_WAKTU = 20_000;

function alamat(env: Lingkungan) {
  const uji = process.env.BD_SATUSEHAT_URL;
  if (uji && /^http:\/\/127\.0\.0\.1:\d+\/?$/.test(uji)) {
    const dasar = uji.replace(/\/$/, "");
    return { oauth: `${dasar}/oauth2/v1`, fhir: `${dasar}/fhir-r4/v1` };
  }
  return ALAMAT[env];
}

let token: { kunci: string; nilai: string; kedaluwarsa: number } | null = null;

export function lupakanToken() {
  token = null;
}

async function ambil(url: string, init: RequestInit) {
  try {
    return await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(BATAS_WAKTU) });
  } catch {
    throw new GalatSatusehat("SEMENTARA", "Layanan SATUSEHAT tidak dapat dihubungi.");
  }
}

async function ringkasGalat(res: Response) {
  const teks = await res.text().catch(() => "");
  try {
    const j = JSON.parse(teks) as { issue?: { diagnostics?: string; details?: { text?: string } }[] };
    const isu = j.issue?.map((i) => i.diagnostics ?? i.details?.text).filter(Boolean);
    if (isu?.length) return isu.join("; ").slice(0, 300);
  } catch {}
  return teks.slice(0, 120) || res.statusText;
}

async function ambilToken(k: Kredensial) {
  const kunci = `${k.environment}:${k.clientId}`;
  if (token && token.kunci === kunci && token.kedaluwarsa > Date.now() + 60_000) return token.nilai;
  const res = await ambil(`${alamat(k.environment).oauth}/accesstoken?grant_type=client_credentials`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: k.clientId, client_secret: k.clientSecret }),
  });
  if (res.status >= 500 || res.status === 429)
    throw new GalatSatusehat("SEMENTARA", `Layanan token SATUSEHAT sedang bermasalah (${res.status}).`, res.status);
  if (!res.ok) throw new GalatSatusehat("KREDENSIAL", "Client ID atau client secret ditolak SATUSEHAT.", res.status);
  const j = (await res.json()) as { access_token?: string; expires_in?: string | number };
  if (!j.access_token) throw new GalatSatusehat("KREDENSIAL", "SATUSEHAT tidak memberikan token akses.");
  const detik = Number(j.expires_in);
  token = {
    kunci,
    nilai: j.access_token,
    kedaluwarsa: Date.now() + (Number.isFinite(detik) && detik > 0 ? detik : 300) * 1000,
  };
  return token.nilai;
}

export async function fhir<T = Record<string, unknown>>(
  k: Kredensial,
  metode: "GET" | "POST" | "PUT",
  jalur: string,
  badan?: unknown,
): Promise<T> {
  for (let ulang = 0; ; ulang++) {
    const t = await ambilToken(k);
    const res = await ambil(`${alamat(k.environment).fhir}/${jalur}`, {
      method: metode,
      headers: {
        authorization: `Bearer ${t}`,
        accept: "application/json",
        ...(badan === undefined ? {} : { "content-type": "application/json" }),
      },
      body: badan === undefined ? undefined : JSON.stringify(badan),
    });
    if (res.status === 401 && ulang === 0) {
      lupakanToken();
      continue;
    }
    if (res.ok) return (await res.json()) as T;
    const pesan = await ringkasGalat(res);
    if (res.status >= 500 || res.status === 429 || res.status === 408)
      throw new GalatSatusehat("SEMENTARA", `SATUSEHAT sedang bermasalah (${res.status}): ${pesan}`, res.status);
    if (res.status === 401 || res.status === 403)
      throw new GalatSatusehat("KREDENSIAL", `Akses ditolak SATUSEHAT (${res.status}): ${pesan}`, res.status);
    throw new GalatSatusehat("DITOLAK", `Data ditolak SATUSEHAT (${res.status}): ${pesan}`, res.status);
  }
}

type Bundle = { total?: number; entry?: { resource?: { id?: string; resourceType?: string } }[] };

export async function cariIhsPasien(k: Kredensial, nik: string) {
  const b = await fhir<Bundle>(k, "GET", `Patient?identifier=${encodeURIComponent(`${SISTEM.nik}|${nik}`)}`);
  const ids = (b.entry ?? []).map((e) => e.resource?.id).filter((x): x is string => !!x);
  return ids.length === 1 ? ids[0] : ids.length > 1 ? "GANDA" : null;
}

export async function cariDenganIdentifier(k: Kredensial, resource: string, sistem: string, nilai: string) {
  const b = await fhir<Bundle>(k, "GET", `${resource}?identifier=${encodeURIComponent(`${sistem}|${nilai}`)}`);
  return (b.entry ?? []).map((e) => e.resource?.id).find((x): x is string => !!x) ?? null;
}

export async function ujiKoneksi(k: Kredensial, organizationId: string) {
  lupakanToken();
  const o = await fhir<{ id?: string; name?: string }>(k, "GET", `Organization/${encodeURIComponent(organizationId)}`);
  return o.name ?? o.id ?? organizationId;
}
