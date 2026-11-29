import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [
      ".next/**",
      "dist-electron/**",
      "release/**",
      "vendor/**",
      ".devdata/**",
      "src/generated/**",
      "node_modules/**",
    ],
  },
  {
    files: ["scripts/**/*.{js,mjs,cjs}"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
];

export default config;
