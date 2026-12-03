import "server-only";
import { deflateRawSync } from "node:zlib";
import type { JenisKolom } from "@/lib/ekspor";

/**
 * Penulis XLSX minimal tanpa pustaka luar: satu lembar dengan kop praktik, tabel bergaris, baris
 * jumlah, dan blok tanda tangan. Semua teks ditulis sebagai inline string, sehingga isian pasien
 * tidak pernah dibaca Excel sebagai rumus.
 */

export type NilaiSel = string | number | boolean | null | undefined;

export type KolomLembar = { label: string; jenis: JenisKolom };

export type Lembar = {
  nama: string;
  kop: { judul: string; baris: string[] };
  judul: string;
  keterangan: string[];
  kolom: KolomLembar[];
  baris: NilaiSel[][];
  jumlah: { label: string; uang: boolean };
  pengesahan: { tempatTanggal: string; peran: string; nama: string; nomor: string | null };
  catatanKaki: string;
};

/* ---------- ZIP (metode deflate) ---------- */

const TABEL_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABEL_CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zip(berkas: { nama: string; isi: string | Buffer }[]) {
  const lokal: Buffer[] = [];
  const pusat: Buffer[] = [];
  let posisi = 0;
  // Waktu DOS tetap (1 Jan 2026 00:00) agar isi arsip deterministik untuk isi yang sama.
  const waktu = 0;
  const tanggal = ((2026 - 1980) << 9) | (1 << 5) | 1;
  for (const f of berkas) {
    const nama = Buffer.from(f.nama, "utf8");
    const mentah = typeof f.isi === "string" ? Buffer.from(f.isi, "utf8") : f.isi;
    const padat = deflateRawSync(mentah, { level: 6 });
    const crc = crc32(mentah);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(0x0800, 6);
    h.writeUInt16LE(8, 8);
    h.writeUInt16LE(waktu, 10);
    h.writeUInt16LE(tanggal, 12);
    h.writeUInt32LE(crc, 14);
    h.writeUInt32LE(padat.length, 18);
    h.writeUInt32LE(mentah.length, 22);
    h.writeUInt16LE(nama.length, 26);
    h.writeUInt16LE(0, 28);
    lokal.push(h, nama, padat);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(8, 10);
    c.writeUInt16LE(waktu, 12);
    c.writeUInt16LE(tanggal, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(padat.length, 20);
    c.writeUInt32LE(mentah.length, 24);
    c.writeUInt16LE(nama.length, 28);
    c.writeUInt32LE(posisi, 42);
    pusat.push(c, nama);
    posisi += h.length + nama.length + padat.length;
  }
  const ukuranPusat = pusat.reduce((n, b) => n + b.length, 0);
  const akhir = Buffer.alloc(22);
  akhir.writeUInt32LE(0x06054b50, 0);
  akhir.writeUInt16LE(berkas.length, 8);
  akhir.writeUInt16LE(berkas.length, 10);
  akhir.writeUInt32LE(ukuranPusat, 12);
  akhir.writeUInt32LE(posisi, 16);
  return Buffer.concat([...lokal, ...pusat, akhir]);
}

/* ---------- Lembar kerja ---------- */

const BATAS_SEL = 32_767;

export function xml(s: string) {
  return s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function hurufKolom(i: number) {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Tanggal ISO (YYYY-MM-DD) ke nomor seri Excel; null bila bukan tanggal. */
export function seriTanggal(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000 + 25_569;
}

/* Indeks gaya di styles.xml (cellXfs). */
const S = {
  biasa: 0,
  kopJudul: 1,
  kopBaris: 2,
  judul: 3,
  keterangan: 4,
  kepala: 5,
  teks: 6,
  panjang: 7,
  angka: 8,
  uang: 9,
  tanggal: 10,
  jumlahLabel: 11,
  jumlahUang: 12,
  kopGaris: 13,
  ttdNama: 14,
  ttdNomor: 15,
} as const;

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="#,##0"/></numFmts>
<fonts count="6">
<font><sz val="10"/><color rgb="FF0D1F22"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="14"/><color rgb="FF08696B"/><name val="Calibri"/><family val="2"/></font>
<font><sz val="9"/><color rgb="FF526266"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="12"/><color rgb="FF0D1F22"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="10"/><color rgb="FF0D1F22"/><name val="Calibri"/><family val="2"/></font>
<font><u/><b/><sz val="10"/><color rgb="FF0D1F22"/><name val="Calibri"/><family val="2"/></font>
</fonts>
<fills count="3">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFE6F2F2"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="4">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFD5DFE0"/></left><right style="thin"><color rgb="FFD5DFE0"/></right><top style="thin"><color rgb="FFD5DFE0"/></top><bottom style="thin"><color rgb="FFD5DFE0"/></bottom><diagonal/></border>
<border><left/><right/><top/><bottom style="medium"><color rgb="FF087E80"/></bottom><diagonal/></border>
<border><left style="thin"><color rgb="FFD5DFE0"/></left><right style="thin"><color rgb="FFD5DFE0"/></right><top style="medium"><color rgb="FF526266"/></top><bottom style="thin"><color rgb="FFD5DFE0"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="16">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="4" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>
<xf numFmtId="0" fontId="4" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="165" fontId="4" fillId="0" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function selTeks(ref: string, s: string, gaya: number) {
  const t = xml(s.slice(0, BATAS_SEL));
  return `<c r="${ref}" t="inlineStr" s="${gaya}"><is><t xml:space="preserve">${t}</t></is></c>`;
}

function selAngka(ref: string, n: number, gaya: number) {
  return `<c r="${ref}" s="${gaya}"><v>${n}</v></c>`;
}

function selKosong(ref: string, gaya: number) {
  return `<c r="${ref}" s="${gaya}"/>`;
}

function sel(ref: string, v: NilaiSel, jenis: JenisKolom) {
  if (v === null || v === undefined || v === "") {
    const g = jenis === "uang" ? S.uang : jenis === "tanggal" ? S.tanggal : jenis === "angka" ? S.angka : S.teks;
    return selKosong(ref, g);
  }
  if (typeof v === "boolean") return selTeks(ref, v ? "Ya" : "Tidak", S.teks);
  if (typeof v === "number" && Number.isFinite(v)) {
    if (jenis === "uang") return selAngka(ref, v, S.uang);
    if (jenis === "angka") return selAngka(ref, v, S.angka);
    return selTeks(ref, String(v), S.teks);
  }
  const s = String(v);
  if (jenis === "tanggal") {
    const n = seriTanggal(s);
    if (n !== null) return selAngka(ref, n, S.tanggal);
  }
  return selTeks(ref, s, jenis === "panjang" ? S.panjang : S.teks);
}

/** Lebar kolom dari isi terpanjang, dalam satuan karakter Excel. */
function lebarKolom(k: KolomLembar, isi: NilaiSel[]) {
  const panjang = isi.reduce<number>((m, v) => {
    if (v === null || v === undefined) return m;
    const t =
      k.jenis === "tanggal" && typeof v === "string" && seriTanggal(v) !== null
        ? 10
        : k.jenis === "uang" && typeof v === "number"
          ? v.toLocaleString("id-ID").length + 1
          : String(v).length;
    return Math.max(m, t);
  }, 0);
  const kepala = Math.min(k.label.length, 18);
  const batas = k.jenis === "panjang" ? 48 : 36;
  return Math.min(batas, Math.max(8, kepala, panjang) + 2);
}

export function tulisXlsx(l: Lembar) {
  const n = Math.max(1, l.kolom.length);
  const akhirKolom = hurufKolom(n - 1);
  const rows: string[] = [];
  const gabung: string[] = [];
  let r = 0;

  const barisPenuh = (teks: string, gaya: number, tinggi?: number) => {
    r++;
    const sisa = Array.from({ length: n - 1 }, (_, i) => selKosong(`${hurufKolom(i + 1)}${r}`, gaya)).join("");
    rows.push(
      `<row r="${r}"${tinggi ? ` ht="${tinggi}" customHeight="1"` : ""}>${selTeks(`A${r}`, teks, gaya)}${sisa}</row>`,
    );
    if (n > 1) gabung.push(`A${r}:${akhirKolom}${r}`);
  };

  barisPenuh(l.kop.judul, S.kopJudul, 22);
  l.kop.baris.forEach((b, i) => barisPenuh(b, i === l.kop.baris.length - 1 ? S.kopGaris : S.kopBaris));
  r++;
  rows.push(`<row r="${r}" ht="8" customHeight="1"/>`);
  barisPenuh(l.judul, S.judul, 18);
  for (const k of l.keterangan) barisPenuh(k, S.keterangan);
  r++;
  rows.push(`<row r="${r}" ht="6" customHeight="1"/>`);

  r++;
  const barisKepala = r;
  rows.push(
    `<row r="${r}" ht="20" customHeight="1">${l.kolom.map((k, i) => selTeks(`${hurufKolom(i)}${r}`, k.label, S.kepala)).join("")}</row>`,
  );
  for (const b of l.baris) {
    r++;
    rows.push(`<row r="${r}">${l.kolom.map((k, i) => sel(`${hurufKolom(i)}${r}`, b[i], k.jenis)).join("")}</row>`);
  }
  const barisAkhirData = r;

  // Baris jumlah: banyaknya baris, dan total untuk kolom rupiah.
  r++;
  const total = l.kolom.map((k, i) =>
    l.jumlah.uang && k.jenis === "uang"
      ? l.baris.reduce((s, b) => s + (typeof b[i] === "number" ? (b[i] as number) : 0), 0)
      : null,
  );
  rows.push(
    `<row r="${r}">${l.kolom
      .map((_, i) => {
        const ref = `${hurufKolom(i)}${r}`;
        if (i === 0) return selTeks(ref, l.jumlah.label, S.jumlahLabel);
        const t = total[i];
        return t === null ? selKosong(ref, S.jumlahLabel) : selAngka(ref, t, S.jumlahUang);
      })
      .join("")}</row>`,
  );

  // Blok pengesahan di kanan bawah, seperti dokumen cetak.
  const kolomTtd = Math.max(0, n - 3);
  const ttd = (teks: string, gaya: number) => {
    r++;
    rows.push(`<row r="${r}">${selTeks(`${hurufKolom(kolomTtd)}${r}`, teks, gaya)}</row>`);
  };
  r += 2;
  rows.push(`<row r="${r - 1}" ht="8" customHeight="1"/>`);
  rows.push(`<row r="${r}">${selTeks(`${hurufKolom(kolomTtd)}${r}`, l.pengesahan.tempatTanggal, S.biasa)}</row>`);
  ttd(l.pengesahan.peran, S.biasa);
  r += 3;
  ttd(l.pengesahan.nama, S.ttdNama);
  if (l.pengesahan.nomor) ttd(l.pengesahan.nomor, S.ttdNomor);

  const lebar = l.kolom
    .map((k, i) => {
      const w = lebarKolom(
        k,
        l.baris.map((b) => b[i]),
      );
      return `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`;
    })
    .join("");
  const filter = `A${barisKepala}:${akhirKolom}${Math.max(barisKepala, barisAkhirData)}`;
  const namaLembar = l.nama.replace(/[[\]:*?/\\]/g, " ").slice(0, 31) || "Ekspor";

  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${akhirKolom}${r}"/>
<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="${barisKepala}" topLeftCell="A${barisKepala + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${barisKepala + 1}" sqref="A${barisKepala + 1}"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${lebar}</cols>
<sheetData>${rows.join("")}</sheetData>
<autoFilter ref="${filter}"/>
${gabung.length ? `<mergeCells count="${gabung.length}">${gabung.map((g) => `<mergeCell ref="${g}"/>`).join("")}</mergeCells>` : ""}
<printOptions horizontalCentered="1"/>
<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.7" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
<headerFooter><oddFooter>&amp;L&amp;8${xml(l.catatanKaki)}&amp;R&amp;8Halaman &amp;P dari &amp;N</oddFooter></headerFooter>
</worksheet>`;

  const lembarRef = `'${namaLembar.replace(/'/g, "''")}'`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${xml(namaLembar)}" sheetId="1" r:id="rId1"/></sheets>
<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(lembarRef)}!$A$${barisKepala}:$${akhirKolom}$${Math.max(barisKepala, barisAkhirData)}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">${xml(lembarRef)}!$${barisKepala}:$${barisKepala}</definedName></definedNames>
</workbook>`;

  return zip([
    {
      nama: "[Content_Types].xml",
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`,
    },
    {
      nama: "_rels/.rels",
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`,
    },
    {
      nama: "docProps/core.xml",
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(l.judul)}</dc:title><dc:creator>BrinaDental ERM</dc:creator></cp:coreProperties>`,
    },
    {
      nama: "docProps/app.xml",
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>BrinaDental ERM</Application></Properties>`,
    },
    {
      nama: "xl/_rels/workbook.xml.rels",
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    { nama: "xl/workbook.xml", isi: workbook },
    { nama: "xl/styles.xml", isi: STYLES },
    { nama: "xl/worksheets/sheet1.xml", isi: sheet },
  ]);
}
