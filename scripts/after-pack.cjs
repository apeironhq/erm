const { cp } = require("node:fs/promises");
const { existsSync, readFileSync } = require("node:fs");
const path = require("node:path");

exports.default = async function afterPack(context) {
  const main = readFileSync(path.join(context.packager.projectDir, "dist-electron", "main.js"), "utf8");
  if (main.includes("Electron failed to install correctly"))
    throw new Error("dist-electron/main.js membundel paket electron; periksa noExternal di tsup.config.ts");
  const source = path.join(context.packager.projectDir, ".next", "standalone", "node_modules");
  const target = path.join(context.appOutDir, "resources", "app-server", "node_modules");
  if (!existsSync(source)) throw new Error("node_modules server standalone tidak ditemukan");
  await cp(source, target, { recursive: true, dereference: true });
  if (!existsSync(path.join(target, "next", "package.json"))) throw new Error("Penyalinan node_modules server gagal");
};
