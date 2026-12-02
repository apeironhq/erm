export type ItemKelengkapan = {
  kode: string;
  label: string;
  ok: boolean;
  detail?: string;
  tab: "identitas" | "anamnesis" | "odontogram" | "consent" | "tindak-lanjut" | "tindakan";
};

export type BahanKelengkapan = {
  subjektif: string | null;
  objektif: string | null;
  riwayatDikonfirmasi: boolean;
  jumlahDiagnosis: number;
  tindakLanjut: { tidakAda: boolean; instruksi: string | null; tanggalKontrol: string | null } | null;
  tindakan: { nama: string; memerlukanConsent: boolean | null }[];
  tindakanDisetujui: string[];
  /** Consent (bukan penarikan) yang belum diputuskan, berupa daftar tindakannya. */
  drafConsent: string[];
};

export function kunciTindakan(nama: string) {
  return nama.trim().toLocaleLowerCase("id-ID").replace(/\s+/g, " ");
}

export function periksaKelengkapan(b: BahanKelengkapan): ItemKelengkapan[] {
  const tl = b.tindakLanjut;
  const belumDitentukan = b.tindakan.filter((t) => t.memerlukanConsent === null).map((t) => t.nama);
  const disetujui = new Set(b.tindakanDisetujui.map(kunciTindakan));
  const tanpaConsent = b.tindakan
    .filter((t) => t.memerlukanConsent === true && !disetujui.has(kunciTindakan(t.nama)))
    .map((t) => t.nama);
  return [
    {
      kode: "riwayat",
      label: "Riwayat alergi dan penyakit telah ditinjau",
      ok: b.riwayatDikonfirmasi,
      tab: "identitas",
    },
    {
      kode: "soap",
      label: "Subjektif atau objektif terisi",
      ok: !!(b.subjektif?.trim() || b.objektif?.trim()),
      tab: "anamnesis",
    },
    {
      kode: "diagnosis",
      label: "Minimal satu diagnosis",
      ok: b.jumlahDiagnosis > 0,
      tab: "anamnesis",
    },
    {
      kode: "tindak-lanjut",
      label: "Tindak lanjut diisi atau dinyatakan tidak ada",
      ok: !!tl && (tl.tidakAda || !!tl.instruksi?.trim() || !!tl.tanggalKontrol),
      tab: "tindak-lanjut",
    },
    {
      kode: "consent-ditentukan",
      label: "Kebutuhan consent setiap tindakan sudah ditentukan",
      ok: belumDitentukan.length === 0,
      detail: belumDitentukan.length ? belumDitentukan.join(", ") : undefined,
      tab: "tindakan",
    },
    {
      kode: "consent",
      label: "Tindakan yang memerlukan consent memiliki persetujuan yang berlaku",
      ok: tanpaConsent.length === 0,
      detail: tanpaConsent.length ? tanpaConsent.join(", ") : undefined,
      tab: "consent",
    },
    {
      kode: "consent-draf",
      label: "Draf consent sudah diputuskan atau dihapus",
      ok: b.drafConsent.length === 0,
      detail: b.drafConsent.length ? b.drafConsent.join("; ") : undefined,
      tab: "consent",
    },
  ];
}

export function lengkap(items: ItemKelengkapan[]) {
  return items.every((i) => i.ok);
}
