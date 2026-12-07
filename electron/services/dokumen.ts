import { app, BrowserWindow, dialog, shell } from "electron";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { isJenisDokumen, lanskapDariJalur, POLA_JALUR_DOKUMEN, ukuranDariJalur } from "../../src/lib/dokumen";
import { UKURAN_KERTAS, type PengaturanPrinter, type UkuranKertas } from "../../src/lib/kuitansi";

type Kertas = { lebarMm: number; tinggiMm: number; thermal: boolean; ukuran: UkuranKertas | null; lanskap?: boolean };
type Entri = { jendela: BrowserWindow; pdf: Buffer; nama: string; kertas: Kertas };
export type OpsiCetak = { perangkat?: string | null; salinan?: number; senyap?: boolean };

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
  return !!m && isJenisDokumen(m[1]) && (!m[5] || m[1] === "pembayaran");
}

const SKRIP_SIAP = `(async () => {
  if (!document.querySelector(".dk-dokumen, .dk-struk")) return null;
  await document.fonts.ready;
  await Promise.all([...document.images].map((i) => i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; })));
  const s = document.querySelector(".dk-struk");
  if (!s) return { tinggiMm: null };
  const kotak = s.getBoundingClientRect();
  const lebar = Math.round(kotak.width * 25.4 / 96);
  const tinggi = Math.ceil(kotak.height * 25.4 / 96) + 2;
  const gaya = document.createElement("style");
  gaya.textContent = "@page { size: " + lebar + "mm " + tinggi + "mm; margin: 0; }";
  document.body.appendChild(gaya);
  return { tinggiMm: tinggi };
})()`;

/**
 * Tinggi halaman cetak thermal: gulungan panjang yang dikenal driver struk umum ("80(72) x 3276mm",
 * "58(48) x 3276mm"). Driver menolak ukuran lain secara diam-diam: kertas tergulung tetapi polos atau
 * terpotong. Driver berhenti setelah baris terakhir yang berisi, jadi sisa halaman tidak ikut tercetak.
 * PDF pratinjau tetap setinggi isi struk; tinggi ini hanya untuk pengiriman ke printer.
 */
export const TINGGI_GULUNGAN_MM = 3276;

/**
 * Di driver POS-80, Chromium memperbesar isi thermal sekitar 4% (kotak 50 mm tercetak 417 titik, bukan 400),
 * sehingga tepi kanan struk terpotong. Skala 96% mengembalikan ukuran sebenarnya; pada printer yang
 * skalanya sudah tepat, struk hanya sedikit mengecil dan tetap muat.
 */
export const SKALA_THERMAL = 96;

export function opsiHalaman(
  k: Kertas,
): Pick<Electron.WebContentsPrintOptions, "pageSize" | "margins" | "landscape" | "scaleFactor"> {
  if (k.thermal)
    return {
      pageSize: { width: Math.round(k.lebarMm * 1000), height: TINGGI_GULUNGAN_MM * 1000 },
      margins: { marginType: "none" },
      scaleFactor: SKALA_THERMAL,
    };
  if (k.lanskap) return { pageSize: "A4", landscape: true };
  return { pageSize: k.lebarMm === 148 ? "A5" : "A4" };
}

/** @page dokumen harus sama dengan ukuran kertas; bila lebih pendek, Chromium menaruh isi di ujung bawah gulungan. */
export function gayaHalamanThermal(lebarMm: number) {
  return `@page { size: ${lebarMm}mm ${TINGGI_GULUNGAN_MM}mm; margin: 0; }`;
}

async function cetakJendela(jendela: BrowserWindow, k: Kertas, o: OpsiCetak) {
  if (k.thermal)
    await jendela.webContents.executeJavaScript(
      `(() => { const g = document.createElement("style"); g.textContent = ${JSON.stringify(gayaHalamanThermal(k.lebarMm))}; document.body.appendChild(g); })()`,
      true,
    );
  return new Promise<{ ok: boolean; alasan: string | null }>((resolve) => {
    jendela.webContents.print(
      {
        silent: !!o.senyap,
        deviceName: o.perangkat || undefined,
        copies: Math.min(Math.max(o.salinan ?? 1, 1), 5),
        printBackground: true,
        ...opsiHalaman(k),
      },
      (ok, alasan) => resolve({ ok, alasan: ok ? null : alasan || null }),
    );
  });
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
      const siap = (await jendela.webContents.executeJavaScript(SKRIP_SIAP, true)) as {
        tinggiMm: number | null;
      } | null;
      if (!siap) throw new DokumenError("Dokumen tidak ditemukan atau datanya tidak tersedia.");
      const ukuran = ukuranDariJalur(jalur);
      const dasar = UKURAN_KERTAS[ukuran ?? "a4"];
      const lanskap = lanskapDariJalur(jalur);
      const kertas: Kertas = {
        lebarMm: lanskap ? dasar.tinggiMm! : dasar.lebarCetakMm,
        tinggiMm: lanskap ? dasar.lebarMm : dasar.thermal ? (siap.tinggiMm ?? 200) : dasar.tinggiMm!,
        thermal: dasar.thermal,
        ukuran,
        lanskap,
      };
      const pdf = await jendela.webContents.printToPDF({
        preferCSSPageSize: true,
        printBackground: true,
        generateTaggedPDF: true,
        generateDocumentOutline: false,
      });
      const id = randomUUID();
      terbuka.set(id, { jendela, pdf, nama: namaBerkasAman(nama), kertas });
      return { id, pdf: new Uint8Array(pdf), halaman: hitungHalaman(pdf), kertas };
    } catch (err) {
      if (!jendela.isDestroyed()) jendela.destroy();
      throw err instanceof DokumenError ? err : new DokumenError("Dokumen gagal disiapkan.");
    }
  }

  function cetak(id: string, o: OpsiCetak = {}) {
    const e = ambil(id);
    return cetakJendela(e.jendela, e.kertas, o);
  }

  async function cetakLangsung(jalur: string, nama: string, p: PengaturanPrinter) {
    const r = await buat(jalur, nama);
    try {
      const hasil = await cetak(r.id, { perangkat: p.perangkat, salinan: p.salinan, senyap: true });
      return { ...hasil, perangkat: p.perangkat };
    } finally {
      tutup(r.id);
    }
  }

  async function tesCetak(p: PengaturanPrinter) {
    const ukuran = UKURAN_KERTAS[p.ukuran];
    const jendela = new BrowserWindow({
      show: false,
      width: 900,
      height: 1270,
      parent: opsi.induk() ?? undefined,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
    });
    try {
      await jendela.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(halamanTes(p))}`);
      const siap = (await jendela.webContents.executeJavaScript(SKRIP_SIAP, true)) as {
        tinggiMm: number | null;
      } | null;
      const kertas: Kertas = {
        lebarMm: ukuran.lebarCetakMm,
        tinggiMm: ukuran.thermal ? (siap?.tinggiMm ?? 120) : ukuran.tinggiMm!,
        thermal: ukuran.thermal,
        ukuran: p.ukuran,
      };
      return await cetakJendela(jendela, kertas, { perangkat: p.perangkat, salinan: 1, senyap: true });
    } finally {
      if (!jendela.isDestroyed()) jendela.destroy();
    }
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

  return { buat, cetak, cetakLangsung, tesCetak, simpan, tutup, bukaFolder, tutupSemua };
}

function escape(t: string) {
  return t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function halamanTes(p: PengaturanPrinter) {
  const u = UKURAN_KERTAS[p.ukuran];
  const waktu = new Date().toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" });
  const isi = `
    <p class="j">Tes cetak BrinaDental ERM</p>
    <p>Printer: ${escape(p.perangkat ?? "printer bawaan Windows")}</p>
    <p>Kertas: ${escape(u.label)}</p>
    <p>${escape(waktu)}</p>
    <hr>
    <div class="baris"><span>Kiri</span><span>Tengah</span><span>Kanan</span></div>
    <p class="m">0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ</p>
    <div class="baris"><span>Total dibayar</span><strong>Rp1.234.567</strong></div>
    <hr>
    <p class="k">Bila garis tepi kiri, kanan, dan bawah terlihat utuh, ukuran kertas sudah sesuai. Halaman ini tidak memuat data pasien.</p>`;
  const css = u.thermal
    ? `.dk-struk{box-sizing:border-box;width:${u.lebarCetakMm}mm;padding:3mm ${u.lebarMm === 58 ? 2 : 3}mm 6mm;font:${u.lebarMm === 58 ? 7.5 : 8.5}pt/1.4 "Segoe UI",sans-serif;color:#000}
       .bingkai{border:0.4mm solid #000;padding:2mm}`
    : `@page{size:${p.ukuran === "a5" ? "A5" : "A4"};margin:12mm}.dk-dokumen{font:10pt/1.5 "Segoe UI",sans-serif;color:#000}
       .bingkai{border:0.4mm solid #000;padding:6mm;min-height:${(u.tinggiMm ?? 297) - 30}mm;box-sizing:border-box}`;
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Tes cetak</title><style>
    html,body{margin:0;background:#fff}
    p{margin:0 0 1mm}.j{font-weight:600;font-size:1.2em}.m{font-family:Consolas,monospace;overflow-wrap:anywhere}.k{font-size:.88em}
    hr{border:0;border-top:.3mm dashed #000;margin:2mm 0}
    .baris{display:flex;justify-content:space-between;gap:2mm}
    ${css}
  </style></head><body><article class="${u.thermal ? "dk-struk" : "dk-dokumen"}"><div class="bingkai">${isi}</div></article></body></html>`;
}
