import { describe, expect, it } from "vitest";
import { BATAS_DISK_SEMPIT, pesanSebabDatabase, sebabDatabase } from "../../electron/services/sebab-database";

const LEGA = 50 * 1024 ** 3;

describe("sebabDatabase", () => {
  it("mengenali memori virtual Windows habis (error 1455)", () => {
    const log =
      "pg_ctl status kode 0: server is running — log: FATAL:  could not reattach to shared memory (key=0000000000000224, addr=00000205CD6D0000): error code 1455";
    expect(sebabDatabase(log, LEGA)).toBe("memori");
  });

  it("mengenali kegagalan membuat proses koneksi", () => {
    expect(sebabDatabase("LOG:  could not fork new process for connection: Not enough memory", LEGA)).toBe("memori");
  });

  it("mengenali disk penuh dari log maupun dari ruang kosong", () => {
    expect(sebabDatabase("PANIC:  could not write to file: No space left on device", LEGA)).toBe("disk");
    expect(sebabDatabase("log biasa", BATAS_DISK_SEMPIT - 1)).toBe("disk");
  });

  it("tidak menebak bila tidak ada petunjuk", () => {
    expect(sebabDatabase("could not reserve shared memory region: error code 487", LEGA)).toBeNull();
    expect(sebabDatabase("", null)).toBeNull();
  });

  it("pesan selalu menegaskan data tidak direset", () => {
    for (const s of ["memori", "disk", null] as const)
      expect(pesanSebabDatabase(s)).toContain("tidak ada yang direset");
    expect(pesanSebabDatabase("memori")).toContain("Memori komputer hampir habis");
  });
});
