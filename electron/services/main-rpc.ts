import { safeStorage } from "electron";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";

export class RpcError extends Error {
  constructor(
    public kode: string,
    message: string,
  ) {
    super(message);
  }
}

export type Handler = (params: Record<string, unknown>) => unknown | Promise<unknown>;

const MAX_BODY = 64 * 1024;

const handlers: Record<string, Handler> = {
  "dpapi.encrypt": ({ text }) => {
    if (typeof text !== "string") throw new Error("Parameter tidak valid");
    if (!safeStorage.isEncryptionAvailable()) throw new Error("DPAPI tidak tersedia");
    return safeStorage.encryptString(text).toString("base64");
  },
  "dpapi.decrypt": ({ data }) => {
    if (typeof data !== "string") throw new Error("Parameter tidak valid");
    return safeStorage.decryptString(Buffer.from(data, "base64"));
  },
};

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error("Permintaan terlalu besar"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function sameToken(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export type MainRpc = { url: string; token: string; close: () => Promise<void> };

export function startMainRpc(log: (m: string) => void, tambahan: Record<string, Handler> = {}): Promise<MainRpc> {
  const semua: Record<string, Handler> = { ...handlers, ...tambahan };
  const token = randomBytes(32).toString("base64url");
  const server: Server = createServer(async (req, res) => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.method !== "POST" || req.url !== "/rpc") return send(404, { error: "Tidak ditemukan" });
    const auth = req.headers.authorization ?? "";
    if (!sameToken(auth, `Bearer ${token}`)) return send(403, { error: "Akses ditolak" });
    try {
      const body = JSON.parse(await readBody(req)) as { method?: string; params?: Record<string, unknown> };
      const handler = body.method && Object.hasOwn(semua, body.method) ? semua[body.method] : undefined;
      if (!handler) return send(400, { error: "Metode tidak dikenal" });
      send(200, { result: await handler(body.params ?? {}) });
    } catch (err) {
      log(`rpc gagal: ${err instanceof Error ? err.message : String(err)}`);
      if (err instanceof RpcError) return send(400, { error: err.message, kode: err.kode });
      send(500, { error: "Permintaan gagal diproses" });
    }
  });
  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}/rpc`,
        token,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}
