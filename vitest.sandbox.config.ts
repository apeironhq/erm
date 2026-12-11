import path from "node:path";
import { defineConfig } from "vitest/config";

// Uji sandbox SATUSEHAT dipisah dari `npm test`: hanya dijalankan manual lewat `npm run uji:satusehat-sandbox`.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "tests/support/empty.ts"),
    },
  },
  test: {
    include: ["tests/sandbox/**/*.test.ts"],
    environment: "node",
    globalSetup: ["tests/support/pg-global.ts"],
    fileParallelism: false,
    testTimeout: 180_000,
    hookTimeout: 180_000,
  },
});
