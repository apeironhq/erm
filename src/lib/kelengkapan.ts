import { kunciNamaTindakan, labelTindakan, tautanSesuai, type TautanTindakan } from "./consent";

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
  tindakan: {
    kunci: string;
    nama: string;
    gigiFdi: number | null;
    jumlah: number;
    memerlukanConsent: boolean | null;
  }[];
  /** Tautan tindakan dari consent yang berlaku dengan keputusan Setuju (B-01). */
  tindakanDisetujui: TautanTindakan[];
  /** Consent (bukan penarikan) yang belum diputuskan, berupa daftar tindakannya. */
  drafConsent: string[];
};

/** Penormal nama tindakan; dipakai untuk saran dan peringatan, tidak lagi untuk menentukan persetujuan. */
export const kunciTindakan = kunciNamaTindakan;

export function periksaKelengkapan(b: BahanKelengkapan): ItemKelengkapan[] {
  const tl = b.tindakLanjut;
  const belumDitentukan = b.tindakan.filter((t) => t.memerlukanConsent === null).map((t) => labelTindakan(t));
  // Persetujuan dicocokkan lewat kunci tindakan, bukan nama. Tindakan yang nama, gigi, atau jumlahnya berubah
  // setelah persetujuan tidak dianggap disetujui.
  const disetujui = new Map<string, TautanTindakan[]>();
  for (const t of b.tindakanDisetujui) disetujui.set(t.kunci, [...(disetujui.get(t.kunci) ?? []), t]);
  const tanpaConsent = b.tindakan
    .filter((t) => t.memerlukanConsent === true && !(disetujui.get(t.kunci) ?? []).some((x) => tautanSesuai(x, t)))
    .map((t) => (disetujui.has(t.kunci) ? `${labelTindakan(t)} (berubah setelah persetujuan)` : labelTindakan(t)));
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
