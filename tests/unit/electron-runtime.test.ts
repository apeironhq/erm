import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const electronPath = require("electron") as unknown as string;

const script = `
const c = require("node:crypto");
const out = {};
const run = (k, f) => { try { f(); out[k] = "ok"; } catch (e) { out[k] = e.message; } };
run("scrypt", () => c.scryptSync("x", c.randomBytes(16), 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 2 ** 17 * 8 }));
run("aes-256-gcm", () => { const k = c.randomBytes(32), iv = c.randomBytes(12); const e = c.createCipheriv("aes-256-gcm", k, iv); e.update("x"); e.final(); e.getAuthTag(); });
run("sha256", () => c.createHash("sha256").update("x").digest("hex"));
run("timingSafeEqual", () => c.timingSafeEqual(Buffer.from("a"), Buffer.from("a")));
run("webcrypto.getRandomValues", () => globalThis.crypto.getRandomValues(new Uint8Array(15)));
process.stdout.write(JSON.stringify(out));
`;

describe("runtime Node di dalam Electron", () => {
  it("mendukung semua primitif kriptografi yang dipakai server", () => {
    const raw = execFileSync(electronPath, ["-e", script], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
      cwd: path.resolve(import.meta.dirname, "..", ".."),
      timeout: 60_000,
    }).toString();
    const hasil = JSON.parse(raw) as Record<string, string>;
    for (const [k, v] of Object.entries(hasil)) expect(v, k).toBe("ok");
    expect(Object.keys(hasil)).toHaveLength(5);
  });
});
