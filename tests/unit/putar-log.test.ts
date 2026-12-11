import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { putarLog } from "../../electron/services/putar-log";

let dir: string;
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("putar log", () => {
  it("memutar berkas yang melewati batas dan menyimpan tiga berkas lama", () => {
    dir = mkdtempSync(path.join(os.tmpdir(), "bd-log-"));
    const f = path.join(dir, "main.log");
    for (const isi of ["a", "b", "c", "d", "e"]) {
      writeFileSync(f, isi.repeat(20));
      putarLog(f, 10, 3);
    }
    expect(existsSync(f)).toBe(false);
    expect(readFileSync(path.join(dir, "main.1.log"), "utf8")).toBe("e".repeat(20));
    expect(readFileSync(path.join(dir, "main.3.log"), "utf8")).toBe("c".repeat(20));
    expect(existsSync(path.join(dir, "main.4.log"))).toBe(false);
  });

  it("membiarkan berkas kecil dan berkas yang belum ada", () => {
    dir = mkdtempSync(path.join(os.tmpdir(), "bd-log-"));
    const f = path.join(dir, "postgres.log");
    putarLog(f, 10);
    writeFileSync(f, "kecil");
    putarLog(f, 10);
    expect(readFileSync(f, "utf8")).toBe("kecil");
    expect(existsSync(path.join(dir, "postgres.1.log"))).toBe(false);
  });
});
