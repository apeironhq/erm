import { utilityProcess, type UtilityProcess } from "electron";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { sleep } from "./net";

type Options = {
  mode: "dev" | "standalone";
  serverDir: string;
  projectRoot: string;
  port: number;
  env: Record<string, string>;
  log: (message: string) => void;
};

export type NextServer = { origin: string; stop: () => Promise<void> };

function baseEnv() {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined || k.startsWith("ELECTRON_") || k.startsWith("BD_") || k === "DATABASE_URL") continue;
    env[k] = v;
  }
  return env;
}

async function waitReady(origin: string, token: string, timeoutMs: number, exited: () => boolean) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (exited()) throw new Error("Server aplikasi berhenti saat dijalankan");
    try {
      const res = await fetch(`${origin}/api/health`, { headers: { "x-bd-launch": token } });
      if (res.ok) return;
    } catch {}
    await sleep(300);
  }
  throw new Error("Server aplikasi tidak merespons dalam batas waktu");
}

export async function startNextServer(opts: Options): Promise<NextServer> {
  const origin = `http://127.0.0.1:${opts.port}`;
  const env = { ...baseEnv(), ...opts.env, PORT: String(opts.port), HOSTNAME: "127.0.0.1" };
  let exited = false;
  let stopFn: () => Promise<void>;

  if (opts.mode === "standalone") {
    const entry = path.join(opts.serverDir, "server.js");
    if (!existsSync(entry)) throw new Error("Berkas server aplikasi tidak ditemukan");
    const child: UtilityProcess = utilityProcess.fork(entry, [], {
      cwd: opts.serverDir,
      env: { ...env, NODE_ENV: "production" },
      stdio: "pipe",
      serviceName: "BrinaDental ERM Server",
    });
    child.stdout?.on("data", (d: Buffer) => opts.log(d.toString().trim()));
    child.stderr?.on("data", (d: Buffer) => opts.log(d.toString().trim()));
    child.on("exit", (code) => {
      exited = true;
      opts.log(`server berhenti (kode ${code})`);
    });
    stopFn = () =>
      new Promise((resolve) => {
        if (exited) return resolve();
        const timer = setTimeout(resolve, 5000);
        child.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
        child.kill();
      });
  } else {
    const nextBin = path.join(opts.projectRoot, "node_modules", "next", "dist", "bin", "next");
    const node = process.env.BD_NODE ?? "node";
    const child: ChildProcess = spawn(node, [nextBin, "dev", "-H", "127.0.0.1", "-p", String(opts.port)], {
      cwd: opts.projectRoot,
      env: { ...env, NODE_ENV: "development" },
      stdio: "pipe",
      windowsHide: true,
    });
    child.stdout?.on("data", (d: Buffer) => opts.log(d.toString().trim()));
    child.stderr?.on("data", (d: Buffer) => opts.log(d.toString().trim()));
    child.on("exit", (code) => {
      exited = true;
      opts.log(`server dev berhenti (kode ${code})`);
    });
    stopFn = () =>
      new Promise((resolve) => {
        if (exited || !child.pid) return resolve();
        const killer = spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
          windowsHide: true,
          stdio: "ignore",
        });
        killer.on("exit", () => resolve());
      });
  }

  try {
    await waitReady(origin, opts.env.BD_LAUNCH_TOKEN, opts.mode === "dev" ? 180_000 : 60_000, () => exited);
  } catch (err) {
    await stopFn();
    throw err;
  }
  return { origin, stop: stopFn };
}
