import { describe, expect, it } from "vitest";
import {
  buatKodePemulihan,
  kodePemulihanValid,
  normalisasiKodePemulihan,
  RECOVERY_LENGTH,
  tampilkanKodePemulihan,
} from "@/lib/recovery-code";
import { contohNomorRm, setupSchema, usernameSchema } from "@/lib/schemas/auth";
import { buka, bungkus, cocokRahasia, hashRahasia, turunkanKek } from "@/server/auth/crypto";

describe("kode pemulihan", () => {
  it("panjang tetap dan unik", () => {
    const kode = new Set(Array.from({ length: 200 }, buatKodePemulihan));
    expect(kode.size).toBe(200);
    for (const k of kode) expect(k).toHaveLength(RECOVERY_LENGTH);
  });

  it("toleran terhadap ketikan", () => {
    const k = buatKodePemulihan();
    const tampil = tampilkanKodePemulihan(k);
    expect(tampil).toMatch(/^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/);
    expect(kodePemulihanValid(tampil.toLowerCase())).toBe(true);
    expect(normalisasiKodePemulihan(" ab cd-oi l ")).toBe("ABCD011");
    expect(kodePemulihanValid("PENDEK")).toBe(false);
    expect(kodePemulihanValid("U".repeat(RECOVERY_LENGTH))).toBe(false);
  });
});

describe("scrypt", () => {
  it("hash scrypt berformat PHC dan memakai salt acak", async () => {
    const a = await hashRahasia("kata-sandi-uji");
    const b = await hashRahasia("kata-sandi-uji");
    expect(a).toMatch(/^\$scrypt\$ln=17,r=8,p=1\$/);
    expect(a).not.toBe(b);
    expect(await cocokRahasia(a, "kata-sandi-uji")).toBe(true);
    expect(await cocokRahasia(a, "kata-sandi-salah")).toBe(false);
    expect(await cocokRahasia("bukan-phc", "x")).toBe(false);
  });

  it("bungkus kunci dengan KEK dari kata sandi", async () => {
    const { kek, kdf } = await turunkanKek("sandi-backup-uji");
    const dek = Buffer.from("0123456789abcdef0123456789abcdef");
    const wrapped = bungkus(kek, dek);
    const { kek: kek2 } = await turunkanKek("sandi-backup-uji", kdf);
    expect(buka(kek2, wrapped).equals(dek)).toBe(true);
    const { kek: salah } = await turunkanKek("sandi-lain", kdf);
    expect(() => buka(salah, wrapped)).toThrow();
  });
});

describe("skema setup", () => {
  const valid = {
    profil: { namaDokter: "drg. Dokter Sintetis", str: "", sip: "" },
    praktik: {
      namaPraktik: "Praktik Sintetis",
      alamatPraktik: "Jalan Contoh 1",
      teleponPraktik: "",
      zonaWaktu: "Asia/Jakarta",
    },
    formatRm: { prefix: "rm-", panjangAngka: 6, nomorAwal: 1 },
    akun: { username: "Dokter.Uji", password: "sandi-login-uji", konfirmasi: "sandi-login-uji" },
    backup: { password: "sandi-backup-uji", konfirmasi: "sandi-backup-uji" },
    kodePemulihan: buatKodePemulihan(),
  };

  it("menormalkan username dan prefix", () => {
    const r = setupSchema.parse(valid);
    expect(r.akun.username).toBe("dokter.uji");
    expect(r.formatRm.prefix).toBe("RM-");
    expect(r.profil.str).toBeNull();
  });

  it("menolak sandi backup yang sama dengan sandi login", () => {
    const r = setupSchema.safeParse({
      ...valid,
      backup: { password: "sandi-login-uji", konfirmasi: "sandi-login-uji" },
    });
    expect(r.success).toBe(false);
  });

  it("menolak nomor awal yang melebihi panjang angka", () => {
    const r = setupSchema.safeParse({ ...valid, formatRm: { prefix: "", panjangAngka: 3, nomorAwal: 1000 } });
    expect(r.success).toBe(false);
  });

  it("username dan contoh nomor RM", () => {
    expect(usernameSchema.safeParse("ab").success).toBe(false);
    expect(usernameSchema.safeParse("dokter gigi").success).toBe(false);
    expect(contohNomorRm("rm-", 6, 42)).toBe("RM-000042");
  });
});
