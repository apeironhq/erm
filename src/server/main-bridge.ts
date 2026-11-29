import "server-only";

async function call<T>(method: string, params: Record<string, unknown>): Promise<T> {
  const url = process.env.BD_MAIN_RPC_URL;
  const token = process.env.BD_MAIN_RPC_TOKEN;
  if (!url || !token) throw new Error("Saluran ke proses utama tidak tersedia");
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ method, params }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json()) as { result?: T; error?: string };
  if (!res.ok || body.result === undefined) throw new Error(body.error ?? "Proses utama menolak permintaan");
  return body.result;
}

export function dpapiEncrypt(text: string) {
  return call<string>("dpapi.encrypt", { text });
}

export function dpapiDecrypt(data: string) {
  return call<string>("dpapi.decrypt", { data });
}

export function aturLayarPasien(aktif: boolean) {
  return call<boolean>("layar.pasien", { aktif });
}
