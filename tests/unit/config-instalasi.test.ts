import { readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";

const { dir } = await vi.hoisted(async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const p = await import("node:path");
  return { dir: fs.mkdtempSync(p.join(os.tmpdir(), "bd-config-")) };
});

vi.mock("../../electron/paths", () => ({ paths: { config: dir } }));

const { gantiInstalasiId, readConfig } = await import("../../electron/services/config");

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("ganti ID instalasi (Mulai Praktik Baru)", () => {
  it("menulis ID instalasi baru ke config.json dan mempertahankan pengaturan lain", () => {
    const lama = "11111111-1111-4111-8111-111111111111";
    writeFileSync(
      path.join(dir, "config.json"),
      JSON.stringify({ theme: "dark", sidebarCollapsed: true, instalasiId: lama }),
    );
    expect(readConfig().instalasiId).toBe(lama);

    const baru = gantiInstalasiId();
    expect(baru).not.toBe(lama);
    expect(baru).toMatch(/^[0-9a-f-]{36}$/);

    const disimpan = JSON.parse(readFileSync(path.join(dir, "config.json"), "utf8"));
    expect(disimpan).toMatchObject({ theme: "dark", sidebarCollapsed: true, instalasiId: baru });
    expect(readConfig().instalasiId).toBe(baru);
  });
});
