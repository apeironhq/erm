import { describe, expect, it } from "vitest";
import { bacaTindakanCsv, kunciNamaTindakan } from "@/lib/tindakan-csv";

describe("bacaTindakanCsv", () => {
  it("mengenali kolom dari baris judul dalam urutan apa pun", () => {
    const { baris, galat } = bacaTindakanCsv('Tarif (Rp),Nama Tindakan,Kode\n"150.000",Scaling,96.54\n,Konsultasi,\n');
    expect(galat).toEqual([]);
    expect(baris).toEqual([
      { nomor: 2, kode: "96.54", nama: "Scaling", tarif: 150000n },
      { nomor: 3, kode: null, nama: "Konsultasi", tarif: null },
    ]);
  });

  it("tanpa judul memakai urutan kode, nama, tarif; satu kolom dibaca sebagai nama", () => {
    expect(bacaTindakanCsv("23.2;Tumpatan;250000\n").baris[0]).toMatchObject({
      kode: "23.2",
      nama: "Tumpatan",
      tarif: 250000n,
    });
    expect(bacaTindakanCsv("Pencabutan gigi\nKonsultasi\n").baris.map((b) => b.nama)).toEqual([
      "Pencabutan gigi",
      "Konsultasi",
    ]);
  });

  it("melaporkan baris rusak dan nama ganda tanpa menggagalkan baris lain", () => {
    const { baris, galat } = bacaTindakanCsv(
      "kode;nama;tarif\n;Scaling;100000\nA B;Tumpatan;\n;  scaling ;\n;Rontgen;12,5\n;;\n;Pulpotomi;\n",
    );
    expect(baris.map((b) => b.nama)).toEqual(["Scaling", "Pulpotomi"]);
    expect(galat).toEqual([
      { nomor: 3, pesan: expect.stringMatching(/Kode "A B"/) },
      { nomor: 4, pesan: "Nama sama dengan baris 2" },
      { nomor: 5, pesan: expect.stringMatching(/Tarif "12,5"/) },
    ]);
  });

  it("berkas kosong ditolak", () => {
    expect(() => bacaTindakanCsv("")).toThrow(/tidak berisi tindakan/);
    expect(() => bacaTindakanCsv("kode;nama;tarif\n")).toThrow(/tidak berisi tindakan/);
  });

  it("kunci nama mengabaikan huruf besar dan spasi ganda", () => {
    expect(kunciNamaTindakan("  Tumpatan   KOMPOSIT ")).toBe(kunciNamaTindakan("tumpatan komposit"));
  });
});
