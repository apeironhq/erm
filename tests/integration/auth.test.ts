import { Client } from "pg";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { siapkanDatabase } from "../support/db";

vi.mock("@/server/main-bridge", () => ({
  dpapiEncrypt: async (text: string) => Buffer.from(`dpapi:${text}`).toString("base64"),
  dpapiDecrypt: async (data: string) =>
    Buffer.from(data, "base64")
      .toString("utf8")
      .replace(/^dpapi:/, ""),
}));

let url: string;

type Svc = typeof import("@/server/auth/service");
type Audit = typeof import("@/server/audit");
let svc: Svc;
let audit: Audit;
let kode: string;

async function sql<T extends Record<string, unknown>>(text: string, params: unknown[] = []) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    return (await c.query<T>(text, params)).rows;
  } finally {
    await c.end();
  }
}

beforeAll(async () => {
  url = await siapkanDatabase("uji_auth");
  svc = await import("@/server/auth/service");
  audit = await import("@/server/audit");
  const { buatKodePemulihan } = await import("@/lib/recovery-code");
  const { setupSchema } = await import("@/lib/schemas/auth");
  kode = buatKodePemulihan();
  const input = setupSchema.parse({
    profil: { namaDokter: "drg. Dokter Sintetis", str: "", sip: "" },
    praktik: {
      namaPraktik: "Praktik Sintetis",
      alamatPraktik: "Jalan Contoh 1",
      teleponPraktik: "",
      zonaWaktu: "Asia/Makassar",
    },
    formatRm: { prefix: "RM-", panjangAngka: 6, nomorAwal: 1 },
    akun: { username: "dokter", password: "sandi-login-uji", konfirmasi: "sandi-login-uji" },
    backup: { password: "sandi-backup-uji", konfirmasi: "sandi-backup-uji" },
    kodePemulihan: kode,
  });
  await svc.selesaikanSetup(input, null);
});

describe("setup", () => {
  it("menyimpan satu akun dan menolak setup kedua", async () => {
    expect(await svc.sudahSetup()).toBe(true);
    const { setupSchema } = await import("@/lib/schemas/auth");
    await expect(
      svc.selesaikanSetup(
        setupSchema.parse({
          profil: { namaDokter: "Lain", str: "", sip: "" },
          praktik: { namaPraktik: "Lain", alamatPraktik: "Lain", teleponPraktik: "", zonaWaktu: "Asia/Jakarta" },
          formatRm: { prefix: "", panjangAngka: 6, nomorAwal: 1 },
          akun: { username: "lain", password: "sandi-lain-uji1", konfirmasi: "sandi-lain-uji1" },
          backup: { password: "sandi-lain-uji2", konfirmasi: "sandi-lain-uji2" },
          kodePemulihan: kode,
        }),
        null,
      ),
    ).rejects.toThrow(/sudah memiliki akun/);
  });

  it("constraint singleton mencegah akun kedua lewat SQL langsung", async () => {
    await expect(
      sql(
        `INSERT INTO akun_dokter (id, username, password_hash, recovery_hash, updated_at) VALUES (2, 'x', 'x', 'x', now())`,
      ),
    ).rejects.toThrow(/akun_dokter_singleton/);
  });

  it("tidak menyimpan kata sandi atau kode dalam bentuk asli", async () => {
    const [a] = await sql<{ password_hash: string; recovery_hash: string }>(
      `SELECT password_hash, recovery_hash FROM akun_dokter`,
    );
    expect(a.password_hash).not.toContain("sandi-login-uji");
    expect(a.recovery_hash).not.toContain(kode);
    const [k] = await sql<{ dek_terbungkus: string; dek_dpapi: string }>(
      `SELECT dek_terbungkus, dek_dpapi FROM kunci_backup`,
    );
    expect(k.dek_terbungkus.length).toBeGreaterThan(40);
    expect(k.dek_dpapi.length).toBeGreaterThan(40);
  });
});

describe("login dan sesi", () => {
  it("hanya satu sesi aktif", async () => {
    await svc.masuk("dokter", "sandi-login-uji");
    await svc.masuk("DOKTER", "sandi-login-uji");
    const rows = await sql<{ n: string }>(`SELECT count(*) AS n FROM sesi WHERE berakhir_at IS NULL`);
    expect(Number(rows[0].n)).toBe(1);
  });

  it("kunci dan buka kunci", async () => {
    const { id } = await svc.masuk("dokter", "sandi-login-uji");
    await svc.kunciSesi(id, "manual");
    await expect(svc.bukaKunci(id, "salah-sandi-uji")).rejects.toThrow(/tidak sesuai/);
    await svc.bukaKunci(id, "sandi-login-uji");
    const [s] = await sql<{ dikunci_at: Date | null }>(`SELECT dikunci_at FROM sesi WHERE id = $1`, [id]);
    expect(s.dikunci_at).toBeNull();
  });

  it("kunci massal saat Windows dikunci", async () => {
    await svc.masuk("dokter", "sandi-login-uji");
    await svc.kunciSemuaSesi("windows");
    const rows = await sql<{ n: string }>(
      `SELECT count(*) AS n FROM sesi WHERE berakhir_at IS NULL AND dikunci_at IS NULL`,
    );
    expect(Number(rows[0].n)).toBe(0);
  });
});

describe("pemulihan akses", () => {
  it("kode pemulihan hanya berlaku sekali", async () => {
    const { buatKodePemulihan } = await import("@/lib/recovery-code");
    const baru = buatKodePemulihan();
    await svc.pulihkanAkses("dokter", kode, "sandi-baru-uji1", baru);
    await svc.masuk("dokter", "sandi-baru-uji1");
    await expect(svc.pulihkanAkses("dokter", kode, "sandi-baru-uji2", buatKodePemulihan())).rejects.toThrow(
      /kode pemulihan tidak sesuai/,
    );
    await svc.pulihkanAkses("dokter", baru, "sandi-login-uji", buatKodePemulihan());
    await sql(`UPDATE akun_dokter SET gagal_login = 0, terkunci_sampai = NULL`);
  });
});

describe("pengesahan formulir consent (F-02)", () => {
  it("menolak kata sandi salah, mencatat versi, lalu dapat dicabut dengan jejak audit", async () => {
    const t = await import("@/server/consent/template");
    const { VERSI_TEMPLATE_CONSENT } = await import("@/lib/consent");
    await expect(t.sahkanTemplateConsent("drg. Dokter Sintetis", "sandi-salah")).rejects.toThrow("Kata sandi");
    await t.sahkanTemplateConsent("drg. Dokter Sintetis", "sandi-login-uji");
    const [p] = await sql<{ oleh: string; versi: string; at: Date | null }>(
      'SELECT consent_disahkan_oleh oleh, consent_disahkan_versi versi, consent_disahkan_at "at" FROM profil_praktik',
    );
    expect(p.oleh).toBe("drg. Dokter Sintetis");
    expect(p.versi).toBe(VERSI_TEMPLATE_CONSENT);
    expect(p.at).toBeInstanceOf(Date);
    expect((await t.pengesahanTemplateConsent()).status).toBe("SAH");
    await t.cabutPengesahanTemplateConsent("sandi-login-uji");
    const [q] = await sql<{ oleh: string | null }>("SELECT consent_disahkan_oleh oleh FROM profil_praktik");
    expect(q.oleh).toBeNull();
    await expect(t.cabutPengesahanTemplateConsent("sandi-login-uji")).rejects.toThrow("belum disahkan");
    const aksi = (
      await sql<{ aksi: string }>("SELECT aksi FROM audit_log WHERE aksi LIKE 'consent.template%' ORDER BY seq")
    ).map((r) => r.aksi);
    expect(aksi).toEqual([
      "consent.template_autentikasi_gagal",
      "consent.template_disahkan",
      "consent.template_dicabut",
    ]);
  });
});

describe("pembatasan percobaan", () => {
  it("membatasi setelah lima kegagalan dan tetap berlaku walau sandi benar", async () => {
    for (let i = 0; i < 5; i++) await expect(svc.masuk("dokter", `salah-${i}-sandi`)).rejects.toThrow(/tidak sesuai/);
    await expect(svc.masuk("dokter", "sandi-login-uji")).rejects.toThrow(/Terlalu banyak percobaan/);
    const [a] = await sql<{ gagal_login: number; terkunci_sampai: Date }>(
      `SELECT gagal_login, terkunci_sampai FROM akun_dokter`,
    );
    expect(a.gagal_login).toBe(5);
    expect(a.terkunci_sampai.getTime()).toBeGreaterThan(Date.now());
    await sql(`UPDATE akun_dokter SET gagal_login = 0, terkunci_sampai = NULL`);
  });
});

describe("audit", () => {
  it("rantai hash utuh dan mencatat aktivitas", async () => {
    const r = await audit.verifikasiRantaiAudit();
    expect(r.utuh).toBe(true);
    const aksi = (await sql<{ aksi: string }>(`SELECT DISTINCT aksi FROM audit_log`)).map((x) => x.aksi);
    for (const a of [
      "setup.selesai",
      "sesi.mulai",
      "sesi.kunci",
      "sesi.buka",
      "login.gagal",
      "pemulihan.berhasil",
      "pemulihan.gagal",
    ]) {
      expect(aksi).toContain(a);
    }
  });

  it("menolak UPDATE, DELETE, dan TRUNCATE", async () => {
    await expect(sql(`UPDATE audit_log SET aksi = 'x'`)).rejects.toThrow(/hanya dapat ditambah/);
    await expect(sql(`DELETE FROM audit_log`)).rejects.toThrow(/hanya dapat ditambah/);
    await expect(sql(`TRUNCATE audit_log`)).rejects.toThrow(/hanya dapat ditambah/);
  });

  it("mendeteksi manipulasi walau trigger dimatikan", async () => {
    await sql(`ALTER TABLE audit_log DISABLE TRIGGER audit_log_tanpa_ubah`);
    try {
      await sql(`UPDATE audit_log SET ringkasan = '{"diubah":true}' WHERE seq = (SELECT min(seq) + 1 FROM audit_log)`);
      const r = await audit.verifikasiRantaiAudit();
      expect(r.utuh).toBe(false);
    } finally {
      await sql(`ALTER TABLE audit_log ENABLE TRIGGER audit_log_tanpa_ubah`);
    }
  });
});
