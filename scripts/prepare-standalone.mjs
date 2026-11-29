import { existsSync } from "node:fs";
import { cp, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const standalone = path.join(root, ".next", "standalone");

if (!existsSync(path.join(standalone, "server.js"))) {
  console.error("Output standalone tidak ditemukan. Pastikan next.config memakai output: 'standalone'.");
  process.exit(1);
}

await cp(path.join(root, ".next", "static"), path.join(standalone, ".next", "static"), { recursive: true });
if (existsSync(path.join(root, "public"))) {
  await cp(path.join(root, "public"), path.join(standalone, "public"), { recursive: true });
}

for (const name of await readdir(standalone)) {
  if (name.startsWith(".env") || name === ".devdata" || name === "vendor" || name === "release") {
    await rm(path.join(standalone, name), { recursive: true, force: true });
  }
}

console.log("Standalone siap di .next/standalone");
