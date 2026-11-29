const { cp } = require("node:fs/promises");
const { existsSync } = require("node:fs");
const path = require("node:path");

exports.default = async function afterPack(context) {
  const source = path.join(context.packager.projectDir, ".next", "standalone", "node_modules");
  const target = path.join(context.appOutDir, "resources", "app-server", "node_modules");
  if (!existsSync(source)) throw new Error("node_modules server standalone tidak ditemukan");
  await cp(source, target, { recursive: true, dereference: true });
  if (!existsSync(path.join(target, "next", "package.json"))) throw new Error("Penyalinan node_modules server gagal");
};
