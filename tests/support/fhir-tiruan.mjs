import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

export async function jalankanFhirTiruan({
  clientId = "klien-uji",
  clientSecret = "rahasia-uji",
  organizationId = "ORG-UJI-1",
  lokasiId = "LOK-UJI-1",
  practitionerIhs = "PRAK-UJI-1",
  pasien = {},
} = {}) {
  const token = `token-${randomUUID()}`;
  const simpanan = { Encounter: new Map(), Condition: new Map(), Procedure: new Map() };
  const permintaan = [];
  // jedaMs meniru latensi jaringan ke server SATUSEHAT sungguhan.
  const kontrol = { gagal503: 0, putusSetelahSimpan: 0, tolak400: null, jedaMs: 0 };

  const kirim = (res, status, body) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(body === undefined ? "" : JSON.stringify(body));
  };
  const outcome = (pesan) => ({ resourceType: "OperationOutcome", issue: [{ severity: "error", diagnostics: pesan }] });
  const bundle = (entri) => ({
    resourceType: "Bundle",
    type: "searchset",
    total: entri.length,
    entry: entri.map((resource) => ({ resource })),
  });

  const server = createServer(async (req, res) => {
    const u = new URL(req.url ?? "/", "http://127.0.0.1");
    let teks = "";
    for await (const c of req) teks += c;
    permintaan.push({ metode: req.method, jalur: u.pathname, cari: u.search, badan: teks });
    if (kontrol.jedaMs > 0) await new Promise((r) => setTimeout(r, kontrol.jedaMs));

    if (req.method === "POST" && u.pathname === "/oauth2/v1/accesstoken") {
      const f = new URLSearchParams(teks);
      if (u.searchParams.get("grant_type") !== "client_credentials") return kirim(res, 400, outcome("grant_type"));
      if (f.get("client_id") !== clientId || f.get("client_secret") !== clientSecret)
        return kirim(res, 401, outcome("Invalid client"));
      return kirim(res, 200, { access_token: token, token_type: "BearerToken", expires_in: "3599" });
    }
    if (!u.pathname.startsWith("/fhir-r4/v1/")) return kirim(res, 404, outcome("not found"));
    if (req.headers.authorization !== `Bearer ${token}`) return kirim(res, 401, outcome("Unauthorized"));
    if (kontrol.gagal503 > 0) {
      kontrol.gagal503--;
      return kirim(res, 503, outcome("Service Unavailable"));
    }
    const [jenis, id] = u.pathname.slice("/fhir-r4/v1/".length).split("/");

    if (req.method === "GET" && id) {
      if (jenis === "Organization" && id === organizationId)
        return kirim(res, 200, { resourceType: "Organization", id, name: "Organisasi Uji (data uji)" });
      if (jenis === "Practitioner" && id === practitionerIhs)
        return kirim(res, 200, { resourceType: "Practitioner", id });
      if (jenis === "Location" && id === lokasiId) return kirim(res, 200, { resourceType: "Location", id });
      const r = simpanan[jenis]?.get(id);
      return r ? kirim(res, 200, r) : kirim(res, 404, outcome("Resource not found"));
    }
    if (req.method === "GET" && !id) {
      const [sistem, nilai] = (u.searchParams.get("identifier") ?? "").split("|");
      if (jenis === "Patient") {
        const ihs = sistem === "https://fhir.kemkes.go.id/id/nik" ? pasien[nilai] : undefined;
        return kirim(res, 200, bundle(ihs ? [{ resourceType: "Patient", id: ihs }] : []));
      }
      const peta = simpanan[jenis];
      if (!peta) return kirim(res, 404, outcome("not found"));
      const cocok = [...peta.values()].filter((r) =>
        (r.identifier ?? []).some((i) => i.system === sistem && i.value === nilai),
      );
      return kirim(res, 200, bundle(cocok));
    }
    const peta = simpanan[jenis];
    if (!peta) return kirim(res, 404, outcome("not found"));
    let badan;
    try {
      badan = JSON.parse(teks);
    } catch {
      return kirim(res, 400, outcome("Invalid JSON"));
    }
    if (badan.resourceType !== jenis) return kirim(res, 400, outcome("resourceType mismatch"));
    if (kontrol.tolak400 && kontrol.tolak400 === jenis) return kirim(res, 400, outcome(`${jenis} tidak valid (uji)`));
    if (jenis !== "Encounter") {
      const ref = badan.encounter?.reference?.split("/")[1];
      if (!simpanan.Encounter.has(ref)) return kirim(res, 400, outcome("Encounter reference not found"));
    }
    if (req.method === "POST") {
      if (badan.id) return kirim(res, 400, outcome("id not allowed on create"));
      const baru = { ...badan, id: randomUUID() };
      peta.set(baru.id, baru);
      if (kontrol.putusSetelahSimpan > 0) {
        kontrol.putusSetelahSimpan--;
        req.socket.destroy();
        return;
      }
      return kirim(res, 201, baru);
    }
    if (req.method === "PUT") {
      if (!peta.has(id)) return kirim(res, 404, outcome("Resource not found"));
      if (badan.id !== id) return kirim(res, 400, outcome("id mismatch"));
      peta.set(id, badan);
      return kirim(res, 200, badan);
    }
    return kirim(res, 405, outcome("method not allowed"));
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  return {
    url: `http://127.0.0.1:${port}/`,
    simpanan,
    permintaan,
    kontrol,
    tutup: () => new Promise((r) => server.close(() => r())),
  };
}
