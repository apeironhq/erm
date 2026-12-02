import { susunRantai } from "./consent";
import type { JenisDokumen } from "./dokumen";
import type { KeputusanConsent } from "./consent";

export type ItemMenuDokumen = {
  jenis: JenisDokumen;
  id: string;
  versi?: number | null;
  label?: string;
  keterangan?: string;
  nonaktif?: string;
};

type ConsentMenu = {
  id: string;
  consentSebelumnyaId: string | null;
  keputusan: KeputusanConsent | null;
  isi: { tindakan: string[] };
};

/**
 * Daftar dokumen satu kunjungan. Dipakai bersama oleh workspace rekam medis dan halaman Riwayat
 * supaya isi, keterangan, dan aturan nonaktif selalu sama di kedua tempat.
 */
export function daftarDokumenPemeriksaan(
  p: {
    id: string;
    adaOdontogram: boolean;
    adaTindakan: boolean;
    adaPembayaran: boolean;
    consent: ConsentMenu[];
    /** Draf consent masih bisa dilanjutkan (pemeriksaan draf atau koreksi terbuka); di luar itu draf tidak ditawarkan. */
    drafConsentAktif: boolean;
    /** Kunjungan batal hanya menawarkan rekam medis (bertanda dibatalkan) dan consent yang sudah diputuskan. */
    batal?: boolean;
  },
  versi: number | null,
): ItemMenuDokumen[] {
  const rekamMedis: ItemMenuDokumen = {
    jenis: "rekam-medis",
    id: p.id,
    versi,
    keterangan: p.batal ? "Ditandai dibatalkan" : "Seluruh isi kunjungan",
  };
  const item: ItemMenuDokumen[] = p.batal
    ? [rekamMedis]
    : [
        rekamMedis,
        { jenis: "resume", id: p.id, versi, keterangan: "Ringkasan untuk pasien atau rujukan" },
        { jenis: "odontogram", id: p.id, versi, nonaktif: p.adaOdontogram ? undefined : "Odontogram tidak diisi" },
        { jenis: "rencana", id: p.id, versi },
        { jenis: "tindak-lanjut", id: p.id, versi },
        { jenis: "tindakan", id: p.id, versi, nonaktif: p.adaTindakan ? undefined : "Belum ada tindakan" },
        { jenis: "pembayaran", id: p.id, versi, nonaktif: p.adaPembayaran ? undefined : "Pembayaran belum diisi" },
      ];
  for (const r of susunRantai(p.consent)) {
    if (!r.efektif?.keputusan && (p.batal || !p.drafConsentAktif)) continue;
    item.push({
      jenis: "consent",
      id: r.akar.id,
      label: `Informed consent — ${r.akar.isi.tindakan.join(", ") || "tanpa tindakan"}`,
      keterangan: r.efektif?.keputusan ? undefined : "Belum diputuskan",
    });
  }
  return item;
}
