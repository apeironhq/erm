import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.resolve(__dirname, "../../src/styles/tokens.css"), "utf8");

function tokens(block: string) {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)) out[m[1]] = m[2];
  return out;
}

const darkStart = css.indexOf("@media (prefers-color-scheme: dark)");
const light = tokens(css.slice(0, darkStart));
const dark = { ...light, ...tokens(css.slice(darkStart)) };

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: string, b: string) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const TEXT = 4.5;
const UI = 3;

const pairs: [string, string, number][] = [
  ["foreground", "background", TEXT],
  ["foreground", "surface", TEXT],
  ["foreground", "surface-subtle", TEXT],
  ["foreground", "surface-hover", TEXT],
  ["foreground", "surface-selected", TEXT],
  ["muted-foreground", "background", TEXT],
  ["muted-foreground", "surface", TEXT],
  ["muted-foreground", "surface-subtle", TEXT],
  ["primary-text", "surface", TEXT],
  ["primary-text", "background", TEXT],
  ["primary-text", "surface-selected", TEXT],
  ["primary-on", "primary-fill", TEXT],
  ["primary-on", "primary-hover", TEXT],
  ["control-border", "surface", UI],
  ["control-border", "surface-subtle", UI],
  ["focus-ring", "background", UI],
  ["focus-ring", "surface", UI],
  ["focus-ring", "surface-selected", UI],
  ["primary", "surface", UI],
  ["success", "success-bg", TEXT],
  ["warning", "warning-bg", TEXT],
  ["danger", "danger-bg", TEXT],
  ["danger", "surface", TEXT],
  ["info", "info-bg", TEXT],
  ["neutral", "neutral-bg", TEXT],
];

describe.each([
  ["light", light],
  ["dark", dark],
] as const)("kontras token %s (WCAG 2.2 AA)", (_name, t) => {
  it.each(pairs)("%s di atas %s ≥ %d:1", (fg, bg, min) => {
    expect(t[fg], `token ${fg}`).toBeDefined();
    expect(t[bg], `token ${bg}`).toBeDefined();
    expect(Number(ratio(t[fg], t[bg]).toFixed(2))).toBeGreaterThanOrEqual(min);
  });
});
