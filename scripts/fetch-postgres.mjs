import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lockPath = path.join(root, "scripts", "postgres.lock.json");
const vendorDir = path.join(root, "vendor");
const cacheDir = path.join(vendorDir, ".cache");
const extractDir = path.join(vendorDir, ".extract");
const targetDir = path.join(vendorDir, "pgsql");
const keepZip = process.argv.includes("--keep-zip");

const lock = JSON.parse(await readFile(lockPath, "utf8"));
const zipName = `postgresql-${lock.version}-windows-x64-binaries.zip`;
const zipPath = path.join(cacheDir, zipName);
const url = `https://get.enterprisedb.com/postgresql/${zipName}`;

const keepExe = new Set([
  "postgres.exe",
  "initdb.exe",
  "pg_ctl.exe",
  "pg_isready.exe",
  "pg_dump.exe",
  "pg_restore.exe",
  "psql.exe",
]);
const dropTop = ["pgAdmin 4", "doc", "include", "symbols", "StackBuilder", "installer"];
const dropFiles = ["StackBuilder_3rd_party_licenses.txt", "pgAdmin_3rd_party_licenses.txt", "pgAdmin_license.txt"];
const dropDll = [/^wx/i, /^testplug\.dll$/i];
const vcRuntime = ["vcruntime140.dll", "vcruntime140_1.dll", "msvcp140.dll"];

async function sha256(file) {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
}

async function download() {
  await mkdir(cacheDir, { recursive: true });
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Unduhan gagal: HTTP ${res.status}`);
  const total = Number(res.headers.get("content-length") ?? 0);
  let received = 0;
  let lastPct = -1;
  const body = Readable.fromWeb(res.body);
  body.on("data", (chunk) => {
    received += chunk.length;
    const pct = total ? Math.floor((received / total) * 100) : 0;
    if (pct !== lastPct && pct % 10 === 0) {
      lastPct = pct;
      process.stdout.write(`  ${pct}%\n`);
    }
  });
  const tmp = `${zipPath}.part`;
  await pipeline(body, createWriteStream(tmp));
  await rename(tmp, zipPath);
}

async function trim(dir) {
  for (const name of [...dropTop, ...dropFiles]) await rm(path.join(dir, name), { recursive: true, force: true });
  await rm(path.join(dir, "share", "locale"), { recursive: true, force: true });
  for (const f of await readdir(path.join(dir, "bin"))) {
    const lower = f.toLowerCase();
    if ((lower.endsWith(".dll") && !dropDll.some((r) => r.test(f))) || keepExe.has(lower)) continue;
    await rm(path.join(dir, "bin", f), { recursive: true, force: true });
  }
  const system32 = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32");
  for (const dll of vcRuntime) {
    const src = path.join(system32, dll);
    if (!existsSync(src))
      throw new Error(`${dll} tidak ditemukan. Pasang Microsoft Visual C++ Redistributable x64 di mesin build.`);
    await copyFile(src, path.join(dir, "bin", dll));
  }
  for (const f of await readdir(path.join(dir, "lib"))) {
    if (f.toLowerCase().endsWith(".dll")) continue;
    await rm(path.join(dir, "lib", f), { recursive: true, force: true });
  }
}

async function dirSize(dir) {
  let total = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    total += entry.isDirectory() ? await dirSize(p) : (await stat(p)).size;
  }
  return total;
}

if (existsSync(path.join(targetDir, "bin", "postgres.exe"))) {
  const installed = existsSync(path.join(targetDir, "VERSION"))
    ? (await readFile(path.join(targetDir, "VERSION"), "utf8")).trim()
    : "";
  if (installed === lock.version) {
    console.log(`PostgreSQL ${lock.version} sudah tersedia di vendor/pgsql`);
    process.exit(0);
  }
}

if (!existsSync(zipPath)) {
  console.log(`Mengunduh ${url}`);
  await download();
}

const size = (await stat(zipPath)).size;
const digest = await sha256(zipPath);
if (lock.sha256 && lock.sha256 !== digest) {
  await rm(zipPath, { force: true });
  throw new Error(`Checksum tidak cocok untuk ${zipName}. Diharapkan ${lock.sha256}, didapat ${digest}`);
}
if (!lock.sha256) {
  lock.sha256 = digest;
  lock.size = size;
  await writeFile(lockPath, `${JSON.stringify(lock, null, 2)}\n`);
  console.log(`Checksum dicatat ke scripts/postgres.lock.json: ${digest}`);
}

await rm(extractDir, { recursive: true, force: true });
await mkdir(extractDir, { recursive: true });
const tarExe = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
const excludes = dropTop.flatMap((d) => ["--exclude", `pgsql/${d}`]);
const result = spawnSync(tarExe, ["-xf", zipPath, "-C", extractDir, ...excludes], { stdio: "inherit" });
if (result.status !== 0) throw new Error("Ekstraksi zip PostgreSQL gagal");

await trim(path.join(extractDir, "pgsql"));
await rm(targetDir, { recursive: true, force: true });
await rename(path.join(extractDir, "pgsql"), targetDir);
await rm(extractDir, { recursive: true, force: true });
await writeFile(path.join(targetDir, "VERSION"), `${lock.version}\n`);
if (!keepZip) await rm(zipPath, { force: true });

console.log(
  `PostgreSQL ${lock.version} siap di vendor/pgsql (${((await dirSize(targetDir)) / 1024 / 1024).toFixed(1)} MB)`,
);
