import { app, BrowserWindow, dialog, shell } from "electron";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { isJenisDokumen, POLA_JALUR_DOKUMEN } from "../../src/lib/dokumen";

type Entri = { jendela: BrowserWindow; pdf: Buffer; nama: string };

const MAKS_TERBUKA = 4;
const BATAS_MUAT_MS = 60_000;

export class DokumenError extends Error {}

export function namaBerkasAman(nama: string) {
  const dasar = path
    .basename(nama)
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[.-]+/, "")
    .slice(0, 120);
  const tanpaEkstensi = dasar.replace(/\.pdf$/i, "") || "Dokumen";
  return `${tanpaEkstensi}.pdf`;
}

export function jalurDokumenValid(jalur: string) {
  const m = POLA_JALUR_DOKUMEN.exec(jalur);
  return !!m && isJenisDokumen(m[1]);
}

function hitungHalaman(pdf: Buffer) {
  return (pdf.toString("latin1").match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
}

export function layananDokumen(opsi: { origin: () => string | null; induk: () => BrowserWindow | null }) {
  const terbuka = new Map<string, Entri>();
  const disimpan = new Set<string>();

  function tutup(id: string) {
    const e = terbuka.get(id);
    terbuka.delete(id);
    if (e && !e.jendela.isDestroyed()) e.jendela.destroy();
  }

  function ambil(id: string) {
    const e = terbuka.get(id);
    if (!e || e.jendela.isDestroyed()) throw new DokumenError("Dokumen sudah ditutup. Buka pratinjau lagi.");
    return e;
  }

  async function buat(jalur: string, nama: string) {
    const origin = opsi.origin();
    if (!origin) throw new DokumenError("Layanan aplikasi belum siap.");
    if (!jalurDokumenValid(jalur)) throw new DokumenError("Jenis dokumen tidak dikenal.");
    while (terbuka.size >= MAKS_TERBUKA) tutup(terbuka.keys().next().value!);

    const jendela = new BrowserWindow({
      show: false,
      width: 900,
      height: 1270,
      parent: opsi.induk() ?? undefined,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
    });
    try {
      const muat = jendela.loadURL(`${origin}${jalur}`);
      const batas = new Promise<never>((_, tolak) =>
        setTimeout(() => tolak(new DokumenError("Dokumen terlalu lama dimuat.")), BATAS_MUAT_MS),
      );
      await Promise.race([muat, batas]);
      const url = new URL(jendela.webContents.getURL());
      if (`${url.pathname}${url.search}` !== jalur)
        throw new DokumenError("Sesi tidak aktif. Buka kunci aplikasi lalu coba lagi.");
      const siap = await jendela.webContents.executeJavaScript(
        `(async () => {
          if (!document.querySelector(".dk-dokumen")) return false;
          await document.fonts.ready;
          await Promise.all([...document.images].map((i) => i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; })));
          return true;
        })()`,
        true,
      );
      if (!siap) throw new DokumenError("Dokumen tidak ditemukan atau datanya tidak tersedia.");
      const pdf = await jendela.webContents.printToPDF({
        preferCSSPageSize: true,
        printBackground: true,
        generateTaggedPDF: true,
        generateDocumentOutline: false,
      });
      const id = randomUUID();
      terbuka.set(id, { jendela, pdf, nama: namaBerkasAman(nama) });
      return { id, pdf: new Uint8Array(pdf), halaman: hitungHalaman(pdf) };
    } catch (err) {
      if (!jendela.isDestroyed()) jendela.destroy();
      throw err instanceof DokumenError ? err : new DokumenError("Dokumen gagal disiapkan.");
    }
  }

  function cetak(id: string) {
    const e = ambil(id);
    return new Promise<{ ok: boolean; alasan: string | null }>((resolve) => {
      e.jendela.webContents.print({ silent: false, printBackground: true }, (ok, alasan) =>
        resolve({ ok, alasan: ok ? null : alasan || null }),
      );
    });
  }

  async function simpan(id: string) {
    const e = ambil(id);
    const induk = opsi.induk();
    const pilihan = {
      title: "Simpan dokumen PDF",
      defaultPath: path.join(app.getPath("documents"), e.nama),
      filters: [{ name: "Dokumen PDF", extensions: ["pdf"] }],
    };
    const r = induk ? await dialog.showSaveDialog(induk, pilihan) : await dialog.showSaveDialog(pilihan);
    if (r.canceled || !r.filePath) return null;
    const tujuan = /\.pdf$/i.test(r.filePath) ? r.filePath : `${r.filePath}.pdf`;
    await writeFile(tujuan, e.pdf);
    disimpan.add(tujuan);
    return tujuan;
  }

  function bukaFolder(berkas: string) {
    if (!disimpan.has(berkas)) return false;
    shell.showItemInFolder(berkas);
    return true;
  }

  function tutupSemua() {
    for (const id of [...terbuka.keys()]) tutup(id);
  }

  return { buat, cetak, simpan, tutup, bukaFolder, tutupSemua };
}
