import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { panaskanFolder } from "../../electron/services/panaskan";

const sementara: string[] = [];
afterAll(async () => {
  for (const d of sementara) await rm(d, { recursive: true, force: true });
});

describe("panaskanFolder", () => {
  it("membaca semua berkas di subfolder dan mengembalikan jumlahnya", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "bd-panaskan-"));
    sementara.push(dir);
    await mkdir(path.join(dir, "a", "b"), { recursive: true });
    for (let i = 0; i < 40; i++) await writeFile(path.join(dir, "a", i % 2 ? "b" : "", `m${i}.js`), `// ${i}`);
    const hasil = await panaskanFolder(dir, 8);
    expect(hasil.berkas).toBe(40);
    expect(hasil.ms).toBeGreaterThanOrEqual(0);
  });

  it("folder yang tidak ada tidak menggagalkan startup", async () => {
    await expect(panaskanFolder(path.join(os.tmpdir(), "bd-tidak-ada-" + Date.now()))).resolves.toMatchObject({
      berkas: 0,
    });
  });
});
