import { app, dialog, shell, type BrowserWindow } from "electron";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";

export class EksporError extends Error {}

type Panggil = (jalur: string, body?: unknown) => Promise<Response | null>;

const JALUR = "/api/internal/ekspor";
const POLA_TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function namaCsvAman(nama: string) {
  const dasar = path
    .basename(nama)
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[.-]+/, "")
    .slice(0, 120)
    .replace(/\.csv$/i, "");
  return `${dasar || "Ekspor"}.csv`;
}

async function pesanDari(r: Response) {
  const j = (await r.json().catch(() => null)) as { pesan?: unknown } | null;
  return typeof j?.pesan === "string" ? j.pesan : "Ekspor gagal diproses.";
}

/**
 * Menulis berkas ekspor CSV ke lokasi pilihan pengguna. Isi dibuat oleh server setelah lokasi dipilih,
 * lalu hash SHA-256 berkas yang benar-benar tertulis dicatat di audit.
 */
export function layananEkspor(opsi: { panggil: Panggil; induk: () => BrowserWindow | null }) {
  const disimpan = new Set<string>();

  async function simpan(token: string, nama: string) {
    if (!POLA_TOKEN.test(token)) throw new EksporError("Permintaan ekspor tidak valid.");
    const induk = opsi.induk();
    const pilihan = {
      title: "Simpan ekspor CSV",
      defaultPath: path.join(app.getPath("documents"), namaCsvAman(nama)),
      filters: [{ name: "CSV (dapat dibuka di Excel)", extensions: ["csv"] }],
    };
    const r = induk ? await dialog.showSaveDialog(induk, pilihan) : await dialog.showSaveDialog(pilihan);
    if (r.canceled || !r.filePath) {
      await opsi.panggil(JALUR, { aksi: "batal", token }).catch(() => null);
      return null;
    }
    const tujuan = /\.csv$/i.test(r.filePath) ? r.filePath : `${r.filePath}.csv`;

    const isi = await opsi.panggil(JALUR, { aksi: "isi", token });
    if (!isi) throw new EksporError("Server aplikasi belum siap.");
    if (!isi.ok) throw new EksporError(await pesanDari(isi));
    const data = Buffer.from(await isi.arrayBuffer());

    try {
      await writeFile(tujuan, data);
    } catch (err) {
      await opsi.panggil(JALUR, { aksi: "batal", token }).catch(() => null);
      const kode = (err as NodeJS.ErrnoException).code;
      throw new EksporError(
        kode === "EBUSY" || kode === "EPERM"
          ? "Berkas sedang dibuka aplikasi lain atau folder tidak dapat ditulisi. Tutup berkasnya atau pilih lokasi lain."
          : "Berkas tidak dapat ditulis ke lokasi itu.",
      );
    }
    disimpan.add(tujuan);

    const sha256 = createHash("sha256").update(data).digest("hex");
    const selesai = await opsi.panggil(JALUR, {
      aksi: "selesai",
      token,
      berkas: { nama: path.basename(tujuan), ukuran: data.length, sha256 },
    });
    if (!selesai?.ok) throw new EksporError("Berkas tersimpan, tetapi catatan audit gagal ditulis.");
    return { berkas: tujuan, ukuran: data.length, sha256 };
  }

  function bukaFolder(berkas: string) {
    if (!disimpan.has(berkas)) return false;
    shell.showItemInFolder(berkas);
    return true;
  }

  return { simpan, bukaFolder };
}
