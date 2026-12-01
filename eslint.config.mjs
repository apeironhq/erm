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
      ".claude/skills/**",
      ".devdata/**",
      "src/generated/**",
      "node_modules/**",
    ],
  },
  {
    rules: { "@next/next/no-img-element": "off" },
  },
  {
    files: ["scripts/**/*.{js,mjs,cjs}"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
];

export default config;
