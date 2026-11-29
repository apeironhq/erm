import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import electronPath from "electron";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const standalone = process.argv.includes("--standalone");

const child = spawn(electronPath, ["."], {
  cwd: root,
  stdio: "inherit",
  env: {
    ...process.env,
    BD_DATA_DIR: path.join(root, ".devdata", "app"),
    BD_NEXT_MODE: standalone ? "standalone" : "dev",
    BD_NODE: process.execPath,
  },
});

child.on("exit", (code) => process.exit(code ?? 0));
