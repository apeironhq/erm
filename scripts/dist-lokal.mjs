import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build, Platform } from "electron-builder";
import yaml from "js-yaml";

/*
 * Installer buatan lokal (`npm run dist`) tidak membawa sumber pembaruan dan tidak melewati pemeriksaan CI.
 * Namanya diberi akhiran "-lokal" agar tidak tertukar dengan installer rilis resmi yang bernomor versi sama
 * (APPLICATION_AUDIT.md A-01). Rilis resmi tetap dibuat oleh .github/workflows/rilis.yml.
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dasar = yaml.load(readFileSync(path.join(root, "electron-builder.yml"), "utf8"));
const versi = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;

await build({
  targets: Platform.WINDOWS.createTarget(["nsis"]),
  publish: "never",
  config: { ...dasar, win: { ...dasar.win, artifactName: "BrinaDental-Setup-${version}-lokal.${ext}" } },
});
console.log(`installer lokal: release/BrinaDental-Setup-${versi}-lokal.exe (bukan untuk dibagikan sebagai rilis)`);
