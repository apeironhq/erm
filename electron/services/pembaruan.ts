import { pesanRuangKurang } from "../../src/lib/backup";

export type StatusPembaruan =
  | { jenis: "idle"; terkonfigurasi: boolean; terakhirDiperiksa: string | null }
  | { jenis: "memeriksa" }
  | { jenis: "terbaru"; terakhirDiperiksa: string }
  | { jenis: "offline" }
  | { jenis: "periksa-gagal"; pesan: string }
  | { jenis: "tersedia"; versi: string; catatan: string; ukuran: number | null; ditunda: boolean }
  | { jenis: "mengunduh"; versi: string; persen: number; diterima: number; total: number; kecepatan: number }
  | { jenis: "unduh-gagal"; versi: string; pesan: string }
  | { jenis: "siap"; versi: string; catatan: string; ditunda: boolean }
  | { jenis: "draf-aktif"; versi: string }
  | { jenis: "verifikasi"; versi: string }
  | { jenis: "backup"; versi: string }
  | { jenis: "siap-pasang"; versi: string; backup: string }
  | { jenis: "memasang"; versi: string }
  | { jenis: "berhasil"; versi: string; catatan: string }
  | { jenis: "gagal"; pesan: string; versi: string | null };

export type InfoRilis = { versi: string; catatan: string; ukuran: number | null; sha512: string };

export type DepPembaruan = {
  terkonfigurasi: () => boolean;
  online: () => boolean;
  periksa: () => Promise<InfoRilis | null>;
  unduh: (
    progres: (p: { persen: number; diterima: number; total: number; kecepatan: number }) => void,
  ) => Promise<string>;
  adaPerubahan: () => boolean;
  ruangKosong: () => Promise<number>;
  verifikasiBerkas: (berkas: string, sha512: string) => Promise<boolean>;
  hapusBerkas: (berkas: string) => Promise<void>;
  backupPraUpdate: () => Promise<string>;
  pasang: (info: InfoRilis, backup: string) => Promise<void>;
  kirim: (s: StatusPembaruan) => void;
  sekarang: () => Date;
};

const POLA_OFFLINE =
  /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENETUNREACH|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION/i;
const MB = 1024 * 1024;

function pesanDari(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}

export class Pembaruan {
  status: StatusPembaruan;
  private info: InfoRilis | null = null;
  private berkas: string | null = null;
  private terakhir: string | null = null;
  private versiDitunda: string | null = null;
  private sibuk = false;

  constructor(private d: DepPembaruan) {
    this.status = { jenis: "idle", terkonfigurasi: d.terkonfigurasi(), terakhirDiperiksa: null };
  }

  private atur(s: StatusPembaruan) {
    this.status = s;
    this.d.kirim(s);
  }

  private ditunda(versi: string) {
    return this.versiDitunda === versi;
  }

  async periksa(manual: boolean) {
    if (this.sibuk) return this.status;
    if (!this.d.terkonfigurasi()) {
      this.atur({ jenis: "idle", terkonfigurasi: false, terakhirDiperiksa: this.terakhir });
      return this.status;
    }
    if (this.berkas && this.info) {
      if (manual) this.versiDitunda = null;
      this.atur({
        jenis: "siap",
        versi: this.info.versi,
        catatan: this.info.catatan,
        ditunda: this.ditunda(this.info.versi),
      });
      return this.status;
    }
    if (!this.d.online()) {
      this.atur({ jenis: "offline" });
      return this.status;
    }
    this.sibuk = true;
    this.atur({ jenis: "memeriksa" });
    try {
      const info = await this.d.periksa();
      this.terakhir = this.d.sekarang().toISOString();
      if (!info) {
        this.info = null;
        this.atur({ jenis: "terbaru", terakhirDiperiksa: this.terakhir });
      } else {
        this.info = info;
        if (manual) this.versiDitunda = null;
        this.atur({
          jenis: "tersedia",
          versi: info.versi,
          catatan: info.catatan,
          ukuran: info.ukuran,
          ditunda: this.ditunda(info.versi),
        });
      }
    } catch (err) {
      const pesan = pesanDari(err);
      this.atur(
        POLA_OFFLINE.test(pesan) || !this.d.online()
          ? { jenis: "offline" }
          : { jenis: "periksa-gagal", pesan: "Pemeriksaan pembaruan belum berhasil. Coba lagi nanti." },
      );
    } finally {
      this.sibuk = false;
    }
    return this.status;
  }

  nanti() {
    if (!this.info) return this.status;
    this.versiDitunda = this.info.versi;
    if (this.status.jenis === "tersedia" || this.status.jenis === "siap") this.atur({ ...this.status, ditunda: true });
    return this.status;
  }

  async unduh() {
    const info = this.info;
    if (!info || this.sibuk) return this.status;
    if (!this.d.online()) {
      this.atur({ jenis: "unduh-gagal", versi: info.versi, pesan: "Tidak dapat mengunduh saat offline." });
      return this.status;
    }
    this.sibuk = true;
    this.atur({ jenis: "mengunduh", versi: info.versi, persen: 0, diterima: 0, total: info.ukuran ?? 0, kecepatan: 0 });
    try {
      const berkas = await this.d.unduh((p) =>
        this.atur({ jenis: "mengunduh", versi: info.versi, ...p, persen: Math.min(100, Math.max(0, p.persen)) }),
      );
      this.berkas = berkas;
      this.atur({ jenis: "siap", versi: info.versi, catatan: info.catatan, ditunda: false });
    } catch (err) {
      this.berkas = null;
      const pesan = pesanDari(err);
      this.atur({
        jenis: "unduh-gagal",
        versi: info.versi,
        pesan: /sha512|checksum|mismatch/i.test(pesan)
          ? "Paket pembaruan rusak atau tidak sah. Unduhan dibuang."
          : /not signed by the application owner|publisherNames/i.test(pesan)
            ? "Paket pembaruan tidak ditandatangani oleh penerbit BrinaDental dan tidak dipasang. Unduhan dibuang."
            : POLA_OFFLINE.test(pesan)
              ? "Koneksi terputus saat mengunduh."
              : "Unduhan belum selesai.",
      });
    } finally {
      this.sibuk = false;
    }
    return this.status;
  }

  async siapkan() {
    const info = this.info;
    const berkas = this.berkas;
    if (!info || !berkas || this.sibuk) return this.status;
    if (this.d.adaPerubahan()) {
      this.atur({ jenis: "draf-aktif", versi: info.versi });
      return this.status;
    }
    this.sibuk = true;
    try {
      this.atur({ jenis: "verifikasi", versi: info.versi });
      const perlu = (info.ukuran ?? 200 * MB) * 2 + 300 * MB;
      const tersedia = await this.d.ruangKosong();
      if (tersedia < perlu) {
        this.atur({
          jenis: "gagal",
          versi: info.versi,
          pesan: pesanRuangKurang(
            "Ruang disk tidak cukup untuk memasang pembaruan. Kosongkan ruang lalu coba lagi.",
            perlu,
            tersedia,
          ),
        });
        return this.status;
      }
      if (!(await this.d.verifikasiBerkas(berkas, info.sha512))) {
        await this.d.hapusBerkas(berkas).catch(() => {});
        this.berkas = null;
        this.atur({
          jenis: "gagal",
          versi: info.versi,
          pesan: "Paket pembaruan rusak atau tidak sah dan tidak dipasang. Unduh ulang pembaruan.",
        });
        return this.status;
      }
      this.atur({ jenis: "backup", versi: info.versi });
      let backup: string;
      try {
        backup = await this.d.backupPraUpdate();
      } catch (err) {
        this.atur({
          jenis: "gagal",
          versi: info.versi,
          pesan: `Backup sebelum pembaruan gagal, instalasi ditunda. ${pesanDari(err)}`.trim(),
        });
        return this.status;
      }
      this.atur({ jenis: "siap-pasang", versi: info.versi, backup });
    } finally {
      this.sibuk = false;
    }
    return this.status;
  }

  async pasang() {
    const info = this.info;
    if (!info || this.status.jenis !== "siap-pasang" || this.sibuk) return this.status;
    if (this.d.adaPerubahan()) {
      this.atur({ jenis: "draf-aktif", versi: info.versi });
      return this.status;
    }
    const backup = this.status.backup;
    this.sibuk = true;
    this.atur({ jenis: "memasang", versi: info.versi });
    try {
      await this.d.pasang(info, backup);
    } catch (err) {
      this.sibuk = false;
      this.atur({
        jenis: "gagal",
        versi: info.versi,
        pesan: `Pembaruan belum dapat dipasang. ${pesanDari(err)}`.trim(),
      });
    }
    return this.status;
  }

  laporkan(s: StatusPembaruan) {
    this.atur(s);
  }
}
