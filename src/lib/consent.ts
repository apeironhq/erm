/**
 * Versi isi formulir consent: kalimat pernyataan persetujuan, penolakan, dan penarikan, butir penjelasan, dan
 * metode bukti. Naikkan setiap kali salah satunya berubah, agar klinik mengesahkan ulang isi yang baru (F-02).
 */
export const VERSI_TEMPLATE_CONSENT = "2026-12-10";

export type StatusTemplateConsent =
  { status: "BELUM" } | { status: "SAH" | "BERUBAH"; oleh: string; at: string; versi: string };

export function statusTemplateConsent(p: {
  consentDisahkanOleh: string | null;
  consentDisahkanAt: Date | null;
  consentDisahkanVersi: string | null;
}): StatusTemplateConsent {
  if (!p.consentDisahkanOleh || !p.consentDisahkanAt || !p.consentDisahkanVersi) return { status: "BELUM" };
  return {
    status: p.consentDisahkanVersi === VERSI_TEMPLATE_CONSENT ? "SAH" : "BERUBAH",
    oleh: p.consentDisahkanOleh,
    at: p.consentDisahkanAt.toISOString(),
    versi: p.consentDisahkanVersi,
  };
}

export type KeputusanConsent = "SETUJU" | "MENOLAK" | "DITARIK" | "TIDAK_DIPERLUKAN";
export type PemberiConsent = "PASIEN" | "WALI";
export type MetodeBukti = "TANDA_TANGAN_LAYAR" | "FORMULIR_KERTAS" | "LAINNYA";
export type JalurConsent = "WORKSPACE" | "LAYAR_PASIEN";

export const LABEL_KEPUTUSAN: Record<KeputusanConsent, string> = {
  SETUJU: "Setuju",
  MENOLAK: "Menolak",
  DITARIK: "Ditarik kembali",
  TIDAK_DIPERLUKAN: "Tidak diperlukan",
};

export const LABEL_PEMBERI: Record<PemberiConsent, string> = {
  PASIEN: "Diri sendiri",
  WALI: "Wali atau keluarga",
};

/**
 * Pilihan hubungan pasien/wali dengan pasien, sesuai formulir persetujuan tindakan kedokteran gigi. Selain "Diri
 * sendiri", semuanya disimpan sebagai WALI dengan teks hubungan di wali_keterangan; "Lainnya" diketik manual.
 */
export const HUBUNGAN_WALI = ["Orang tua", "Wali", "Suami", "Istri"] as const;

/** Teks hubungan untuk tampilan dan dokumen, misalnya "Diri sendiri" atau "Orang tua". */
export function labelHubungan(isi: Pick<IsiConsent, "pemberiHubungan" | "waliKeterangan">) {
  if (isi.pemberiHubungan === "PASIEN") return "Diri sendiri";
  if (isi.pemberiHubungan === "WALI") return isi.waliKeterangan || LABEL_PEMBERI.WALI;
  return null;
}

export const LABEL_METODE: Record<MetodeBukti, string> = {
  TANDA_TANGAN_LAYAR: "Tanda tangan di layar",
  FORMULIR_KERTAS: "Formulir kertas bertanda tangan",
  LAINNYA: "Lainnya",
};

export const LABEL_JALUR: Record<JalurConsent, string> = {
  WORKSPACE: "Dicatat dokter di workspace",
  LAYAR_PASIEN: "Dikonfirmasi di layar pasien",
};

/** Tindakan kunjungan yang dicakup consent, ditautkan lewat kunci tetap tindakan (B-01). */
export type TautanTindakan = {
  kunci: string;
  nama: string;
  gigiFdi: number | null;
  jumlah: number;
};

export function labelTindakan(t: { nama: string; gigiFdi?: number | null; jumlah?: number | null }) {
  const rinci = [t.gigiFdi ? `gigi ${t.gigiFdi}` : null, t.jumlah && t.jumlah > 1 ? `${t.jumlah}×` : null].filter(
    Boolean,
  );
  return rinci.length ? `${t.nama} (${rinci.join(", ")})` : t.nama;
}

export function kunciNamaTindakan(nama: string) {
  return nama.trim().toLocaleLowerCase("id-ID").replace(/\s+/g, " ");
}

/** Tautan masih sama dengan tindakan saat ini: nama, gigi, dan jumlah tidak berubah sejak ditautkan. */
export function tautanSesuai(
  tautan: Pick<TautanTindakan, "nama" | "gigiFdi" | "jumlah">,
  tindakan: { nama: string; gigiFdi: number | null; jumlah: number },
) {
  return (
    kunciNamaTindakan(tautan.nama) === kunciNamaTindakan(tindakan.nama) &&
    (tautan.gigiFdi ?? null) === (tindakan.gigiFdi ?? null) &&
    tautan.jumlah === tindakan.jumlah
  );
}

export type IsiConsent = {
  /** Label semua tindakan yang dijelaskan (tertaut maupun ketik bebas), untuk tampilan dan dokumen. */
  tindakan: string[];
  /** Tindakan kunjungan yang tertaut; hanya ini yang dihitung sebagai persetujuan. */
  tautan: TautanTindakan[];
  /** Tindakan ketik bebas yang tidak tertaut ke daftar tindakan kunjungan. */
  tindakanLepas: string[];
  indikasi: string | null;
  manfaat: string | null;
  risiko: string | null;
  alternatif: string | null;
  /** Diagnosis yang dijelaskan, diisi otomatis dari Anamnesis dan boleh diubah dokter. */
  diagnosis: string | null;
  /** Tata cara tindakan, misalnya jenis anestesi. */
  tataCara: string | null;
  risikoTidakDilakukan: string | null;
  prognosis: string | null;
  perkiraanBiaya: string | null;
  /** Tanggal lahir pasien/wali, format YYYY-MM-DD. */
  pemberiTglLahir: string | null;
  /** Saksi dari tenaga kesehatan. */
  saksiNama: string | null;
  pemberiHubungan: PemberiConsent | null;
  pemberiNama: string | null;
  waliKeterangan: string | null;
  metodeBukti: MetodeBukti | null;
  buktiKeterangan: string | null;
};

/**
 * Butir informasi yang dijelaskan, berurutan seperti bagian C formulir persetujuan tindakan kedokteran gigi.
 * "tindakan" mencakup daftar tindakan dan tata caranya; "manfaat" adalah kolom lama yang kini berjudul Tujuan.
 */
export const BUTIR_PENJELASAN = [
  { kunci: "diagnosis", judul: "Diagnosis" },
  { kunci: "indikasi", judul: "Indikasi" },
  { kunci: "tindakan", judul: "Tindakan dan tata cara" },
  { kunci: "manfaat", judul: "Tujuan" },
  { kunci: "risiko", judul: "Risiko dan komplikasi" },
  { kunci: "alternatif", judul: "Alternatif dan risikonya" },
  { kunci: "risikoTidakDilakukan", judul: "Risiko bila tidak dilakukan" },
  { kunci: "prognosis", judul: "Prognosis" },
  { kunci: "perkiraanBiaya", judul: "Perkiraan biaya" },
] as const;

export function keputusanDiizinkan(penarikan: boolean, jalur: JalurConsent): KeputusanConsent[] {
  if (penarikan) return ["DITARIK"];
  return jalur === "LAYAR_PASIEN" ? ["SETUJU", "MENOLAK"] : ["SETUJU", "MENOLAK", "TIDAK_DIPERLUKAN"];
}

export function syaratLayarPasien(isi: IsiConsent, penarikan: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  if (isi.tindakan.length === 0) e.tindakan = "Tambahkan minimal satu tindakan terkait";
  if (!penarikan) {
    if (!isi.indikasi) e.indikasi = "Isi indikasi";
    if (!isi.manfaat) e.manfaat = "Isi tujuan";
    if (!isi.risiko) e.risiko = "Isi risiko dan komplikasi";
    if (!isi.alternatif) e.alternatif = "Isi alternatif dan risikonya, atau tulis bahwa tidak ada alternatif";
    if (!isi.risikoTidakDilakukan) e.risikoTidakDilakukan = "Isi risiko bila tindakan tidak dilakukan";
  }
  if (!isi.pemberiHubungan) e.pemberiHubungan = "Pilih hubungan dengan pasien";
  if (!isi.pemberiNama) e.pemberiNama = "Isi nama pasien/wali";
  if (isi.pemberiHubungan === "WALI" && !isi.waliKeterangan) e.waliKeterangan = "Tulis hubungan dengan pasien";
  if (!isi.metodeBukti) e.metodeBukti = "Pilih metode bukti";
  if (isi.metodeBukti === "LAINNYA" && !isi.buktiKeterangan) e.buktiKeterangan = "Jelaskan metode bukti";
  return e;
}

export function periksaKeputusan(
  isi: IsiConsent,
  input: { keputusan: KeputusanConsent; alasan: string | null; adaTandaTangan: boolean },
  konteks: { penarikan: boolean; jalur: JalurConsent },
): Record<string, string> {
  if (!keputusanDiizinkan(konteks.penarikan, konteks.jalur).includes(input.keputusan)) {
    return { keputusan: "Keputusan ini tidak dapat dicatat di sini" };
  }
  if (input.keputusan === "TIDAK_DIPERLUKAN") {
    const e: Record<string, string> = {};
    if (isi.tindakan.length === 0) e.tindakan = "Tambahkan minimal satu tindakan terkait";
    if (!input.alasan) e.alasan = "Jelaskan dasar consent tidak diperlukan";
    return e;
  }
  const e = syaratLayarPasien(isi, konteks.penarikan);
  if (isi.metodeBukti === "TANDA_TANGAN_LAYAR") {
    if (konteks.jalur !== "LAYAR_PASIEN")
      e.metodeBukti = "Tanda tangan di layar hanya dapat direkam melalui layar pasien";
    else if (!input.adaTandaTangan) e.tandaTangan = "Tanda tangan belum diisi";
  } else if (input.adaTandaTangan) {
    e.tandaTangan = "Tanda tangan hanya direkam untuk metode tanda tangan di layar";
  }
  return e;
}

export type RantaiConsent<
  T extends { id: string; consentSebelumnyaId: string | null; keputusan: KeputusanConsent | null },
> = {
  akar: T;
  urutan: T[];
  efektif: T | null;
};

export function susunRantai<
  T extends { id: string; consentSebelumnyaId: string | null; keputusan: KeputusanConsent | null },
>(daftar: T[]): RantaiConsent<T>[] {
  const berikut = new Map(daftar.filter((c) => c.consentSebelumnyaId).map((c) => [c.consentSebelumnyaId!, c]));
  return daftar
    .filter((c) => !c.consentSebelumnyaId)
    .map((akar) => {
      const urutan = [akar];
      let n = berikut.get(akar.id);
      while (n) {
        urutan.push(n);
        n = berikut.get(n.id);
      }
      const efektif = [...urutan].reverse().find((c) => c.keputusan !== null) ?? null;
      return { akar, urutan, efektif };
    });
}

export function disetujui(rantai: { efektif: { keputusan: KeputusanConsent | null } | null }) {
  return rantai.efektif?.keputusan === "SETUJU";
}
