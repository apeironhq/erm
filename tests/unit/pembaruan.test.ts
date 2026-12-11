import { describe, expect, it } from "vitest";
import { Pembaruan, type DepPembaruan, type InfoRilis, type StatusPembaruan } from "../../electron/services/pembaruan";

const RILIS: InfoRilis = { versi: "0.0.2", catatan: "Perbaikan uji", ukuran: 100 * 1024 * 1024, sha512: "abc" };

function buat(patch: Partial<DepPembaruan> = {}) {
  const riwayat: StatusPembaruan["jenis"][] = [];
  const panggilan = { pasang: 0, backup: 0, hapus: 0 };
  const d: DepPembaruan = {
    terkonfigurasi: () => true,
    online: () => true,
    periksa: async () => RILIS,
    unduh: async (p) => {
      p({ persen: 50, diterima: 1, total: 2, kecepatan: 1 });
      return "C:\\cache\\setup.exe";
    },
    adaPerubahan: () => false,
    ruangKosong: async () => 10 * 1024 * 1024 * 1024,
    verifikasiBerkas: async () => true,
    hapusBerkas: async () => {
      panggilan.hapus++;
    },
    backupPraUpdate: async () => {
      panggilan.backup++;
      return "C:\\backup\\pre-update.bdbak";
    },
    pasang: async () => {
      panggilan.pasang++;
    },
    kirim: (s) => riwayat.push(s.jenis),
    sekarang: () => new Date("2026-11-29T10:00:00Z"),
    ...patch,
  };
  return { p: new Pembaruan(d), riwayat, panggilan };
}

describe("alur pembaruan", () => {
  it("rilis baru terdeteksi dengan catatan perubahan dan dapat ditunda (AC-20)", async () => {
    const { p } = buat();
    const s = await p.periksa(false);
    expect(s).toMatchObject({ jenis: "tersedia", versi: "0.0.2", catatan: "Perbaikan uji", ditunda: false });
    expect(p.nanti()).toMatchObject({ jenis: "tersedia", ditunda: true });
    expect(await p.periksa(false)).toMatchObject({ jenis: "tersedia", ditunda: true });
    expect(await p.periksa(true)).toMatchObject({ jenis: "tersedia", ditunda: false });
  });

  it("tanpa pembaruan, offline, dan belum dikonfigurasi dibedakan", async () => {
    expect(await buat({ periksa: async () => null }).p.periksa(true)).toMatchObject({
      jenis: "terbaru",
      terakhirDiperiksa: "2026-11-29T10:00:00.000Z",
    });
    expect(await buat({ online: () => false }).p.periksa(true)).toMatchObject({ jenis: "offline" });
    expect(
      await buat({
        periksa: async () => {
          throw new Error("getaddrinfo ENOTFOUND github.com");
        },
      }).p.periksa(true),
    ).toMatchObject({ jenis: "offline" });
    expect(
      await buat({
        periksa: async () => {
          throw new Error("HttpError: 404");
        },
      }).p.periksa(true),
    ).toMatchObject({ jenis: "periksa-gagal" });
    expect(await buat({ terkonfigurasi: () => false }).p.periksa(true)).toMatchObject({
      jenis: "idle",
      terkonfigurasi: false,
    });
  });

  it("unduh, verifikasi, backup, lalu pasang hanya setelah konfirmasi", async () => {
    const { p, riwayat, panggilan } = buat();
    await p.periksa(true);
    expect(await p.unduh()).toMatchObject({ jenis: "siap", versi: "0.0.2" });
    expect(await p.siapkan()).toMatchObject({ jenis: "siap-pasang", backup: "C:\\backup\\pre-update.bdbak" });
    expect(panggilan.pasang).toBe(0);
    expect(await p.pasang()).toMatchObject({ jenis: "memasang" });
    expect(panggilan).toMatchObject({ pasang: 1, backup: 1 });
    expect(riwayat).toEqual([
      "memeriksa",
      "tersedia",
      "mengunduh",
      "mengunduh",
      "siap",
      "verifikasi",
      "backup",
      "siap-pasang",
      "memasang",
    ]);
  });

  it("perubahan belum disimpan memblokir instalasi tanpa backup atau restart (AC-22)", async () => {
    let kotor = true;
    const { p, panggilan } = buat({ adaPerubahan: () => kotor });
    await p.periksa(true);
    await p.unduh();
    expect(await p.siapkan()).toMatchObject({ jenis: "draf-aktif" });
    expect(panggilan).toMatchObject({ backup: 0, pasang: 0 });
    kotor = false;
    await p.siapkan();
    kotor = true;
    expect(await p.pasang()).toMatchObject({ jenis: "draf-aktif" });
    expect(panggilan.pasang).toBe(0);
  });

  it("paket rusak ditolak dan dibuang; unduhan rusak tidak dinyatakan siap (AC-22)", async () => {
    const rusak = buat({ verifikasiBerkas: async () => false });
    await rusak.p.periksa(true);
    await rusak.p.unduh();
    expect(await rusak.p.siapkan()).toMatchObject({ jenis: "gagal", pesan: expect.stringMatching(/rusak/) });
    expect(rusak.panggilan).toMatchObject({ hapus: 1, backup: 0, pasang: 0 });
    expect(await rusak.p.pasang()).toMatchObject({ jenis: "gagal" });

    const unduhRusak = buat({
      unduh: async () => {
        throw new Error("sha512 checksum mismatch, expected abc");
      },
    });
    await unduhRusak.p.periksa(true);
    expect(await unduhRusak.p.unduh()).toMatchObject({ jenis: "unduh-gagal", pesan: expect.stringMatching(/rusak/) });
    expect(await unduhRusak.p.siapkan()).toMatchObject({ jenis: "unduh-gagal" });
  });

  it("paket dari penerbit lain ditolak dan tidak dinyatakan siap (F-01)", async () => {
    const lain = buat({
      unduh: async () => {
        // Pesan asli electron-updater saat tanda tangan tidak cocok dengan publisherName aplikasi.
        throw new Error(
          "New version 0.0.2 is not signed by the application owner: publisherNames: BrinaDental, raw info: {}",
        );
      },
    });
    await lain.p.periksa(true);
    expect(await lain.p.unduh()).toMatchObject({
      jenis: "unduh-gagal",
      pesan: expect.stringMatching(/tidak ditandatangani oleh penerbit BrinaDental/),
    });
    expect(await lain.p.siapkan()).toMatchObject({ jenis: "unduh-gagal" });
    expect(lain.panggilan).toMatchObject({ backup: 0, pasang: 0 });
  });

  it("backup gagal atau ruang disk kurang menunda instalasi (AC-22)", async () => {
    const gagal = buat({
      backupPraUpdate: async () => {
        throw new Error("Ruang disk habis saat menulis backup.");
      },
    });
    await gagal.p.periksa(true);
    await gagal.p.unduh();
    expect(await gagal.p.siapkan()).toMatchObject({ jenis: "gagal", pesan: expect.stringMatching(/ditunda/) });
    expect(gagal.panggilan.pasang).toBe(0);

    const sempit = buat({ ruangKosong: async () => 10 * 1024 * 1024 });
    await sempit.p.periksa(true);
    await sempit.p.unduh();
    expect(await sempit.p.siapkan()).toMatchObject({ jenis: "gagal", pesan: expect.stringMatching(/Ruang disk/) });
    expect(sempit.panggilan.backup).toBe(0);
  });
});
