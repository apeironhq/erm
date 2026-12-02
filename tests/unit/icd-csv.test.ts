import { describe, expect, it } from "vitest";
import { bacaIcdCsv, pecahCsv } from "@/lib/icd-csv";

describe("pecahCsv", () => {
  it("memahami kutip, kutip ganda, pemisah dan baris baru di dalam kutip", () => {
    const { baris, nomor } = pecahCsv('a,"b, c","d ""e"""\r\n\r\n"f\ng",h,i\n');
    expect(baris).toEqual([
      ["a", "b, c", 'd "e"'],
      ["f\ng", "h", "i"],
    ]);
    expect(nomor).toEqual([1, 3]);
  });

  it("memilih titik koma atau tab sebelum koma", () => {
    expect(pecahCsv("K00.1;Nama, dengan koma").baris).toEqual([["K00.1", "Nama, dengan koma"]]);
    expect(pecahCsv("K00.1\tNama, dengan koma").baris).toEqual([["K00.1", "Nama, dengan koma"]]);
  });

  it("menolak kutip yang tidak ditutup", () => {
    expect(() => pecahCsv('K00.1,"Nama terbuka\nK00.2,B')).toThrow(/tidak ditutup/);
  });
});

describe("bacaIcdCsv", () => {
  it("kolom tambahan tidak ikut masuk ke nama (A-05)", () => {
    const { entri, kolom } = bacaIcdCsv(
      "K00.1,Supernumerary teeth,ICD10_2010\nK04.6,Periapical abscess with sinus,ICD10_2010\n",
    );
    expect(entri).toEqual([
      { kode: "K00.1", nama: "Supernumerary teeth" },
      { kode: "K04.6", nama: "Periapical abscess with sinus" },
    ]);
    expect(kolom).toMatchObject({ jumlah: 3, judul: null, kode: 0, nama: 1, perluDipilih: true });
  });

  it("memakai baris judul untuk menemukan kolom kode dan nama", () => {
    const { entri, kolom } = bacaIcdCsv('versi;Code;Description\nICD10_2010;K02.1;"Caries of dentine"\n');
    expect(entri).toEqual([{ kode: "K02.1", nama: "Caries of dentine" }]);
    expect(kolom).toMatchObject({ judul: ["versi", "Code", "Description"], kode: 1, nama: 2 });
  });

  it("pemetaan pilihan dokter menggantikan tebakan", () => {
    const teks = "K00.1,Supernumerary teeth,Gigi berlebih\nK02.1,Caries of dentine,Karies dentin\n";
    expect(bacaIcdCsv(teks, { kode: 0, nama: 2 }).entri.map((e) => e.nama)).toEqual(["Gigi berlebih", "Karies dentin"]);
    expect(() => bacaIcdCsv(teks, { kode: 1, nama: 1 })).toThrow(/dua kolom berbeda/);
    expect(() => bacaIcdCsv(teks, { kode: 0, nama: 5 })).toThrow(/dua kolom berbeda/);
    expect(() => bacaIcdCsv(teks, { kode: 1, nama: 2 })).toThrow(/Baris 1 tidak valid/);
  });

  it("jumlah kolom yang berbeda antarbaris ditolak, bukan digabung ke nama", () => {
    expect(() => bacaIcdCsv("K02.1,Caries of dentine\nK02.9,Dental caries, unspecified\n")).toThrow(
      /Baris 2 berisi 3 kolom.*tanda kutip/,
    );
    expect(bacaIcdCsv('K02.1,Caries of dentine\nK02.9,"Dental caries, unspecified"\n').entri[1].nama).toBe(
      "Dental caries, unspecified",
    );
  });

  it("dua kolom tetap dibaca sebagai kode dan nama tanpa perlu memilih", () => {
    const { entri, kolom } = bacaIcdCsv("﻿kode;nama\nsin.1;Kondisi A (data uji)\n");
    expect(entri).toEqual([{ kode: "SIN.1", nama: "Kondisi A (data uji)" }]);
    expect(kolom.perluDipilih).toBe(false);
  });
});
