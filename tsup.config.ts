import { defineConfig } from "tsup";

export default defineConfig({
  entry: { main: "electron/main.ts", preload: "electron/preload.ts" },
  outDir: "dist-electron",
  format: ["cjs"],
  platform: "node",
  target: "node22",
  bundle: true,
  noExternal: [/^(?!electron$|pg-native$).+/],
  external: ["electron", "pg-native"],
  clean: true,
  sourcemap: false,
  minify: false,
  tsconfig: "tsconfig.electron.json",
  loader: { ".woff2": "base64" },
});
