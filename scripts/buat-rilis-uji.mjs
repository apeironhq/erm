import { existsSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build, Platform } from "electron-builder";
import yaml from "js-yaml";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Bawaan: satu patch di atas versi package.json, agar build terpasang selalu melihatnya sebagai pembaruan.
const versiPaket = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
const [ma, mi, pa] = versiPaket.split(".").map(Number);
const versi = process.argv[2] ?? `${ma}.${mi}.${pa + 1}`;
// Argumen kedua (opsional) menentukan folder keluaran; uji tanda tangan memakai dua rilis uji sekaligus.
const keluar = path.resolve(root, process.argv[3] ?? "release-uji");
const unpacked = path.join(root, "release", "win-unpacked");

if (!existsSync(unpacked)) {
  console.error("Jalankan `npm run dist` lebih dulu untuk membuat release/win-unpacked.");
  process.exit(1);
}

const dasar = yaml.load(readFileSync(path.join(root, "electron-builder.yml"), "utf8"));
await rm(keluar, { recursive: true, force: true });
await build({
  targets: Platform.WINDOWS.createTarget(["nsis"]),
  prepackaged: unpacked,
  publish: "never",
  config: {
    ...dasar,
    afterPack: undefined,
    extraMetadata: { version: versi },
    directories: { ...dasar.directories, output: keluar },
    publish: { provider: "generic", url: "http://127.0.0.1:1/" },
    releaseInfo: {
      releaseNotes: `Rilis uji ${versi} (data uji)\n- Perbaikan sintetis A\n- Perbaikan sintetis B`,
    },
  },
});
console.log(`rilis uji ${versi} tersedia di ${keluar}`);
