import type { StatusInfo } from "@/lib/schemas/pasien";
import type { DrafInput, StatusPemeriksaan } from "@/lib/schemas/pemeriksaan";
import type { ZonaPraktik } from "@/lib/time";
import type { DataConsent } from "@/server/consent/service";
import type { DataOdontogram, KondisiGigi, OdontogramLalu } from "@/server/pemeriksaan/odontogram";

export type DiagnosisItem = { icdId: number; kode: string; nama: string; peran: "UTAMA" | "SEKUNDER" };

export type IsiWorkspace = {
  waktuKunjungan: string;
  subjektif: string;
  objektif: string;
  rencanaPerawatan: string;
  riwayatDikonfirmasi: boolean;
  diagnosis: DiagnosisItem[];
  tindakLanjut: { tidakAda: boolean; instruksi: string; tanggalKontrol: string };
};

export type PasienWorkspace = {
  id: string;
  nama: string;
  nomorRm: string;
  nik: string | null;
  tempatLahir: string | null;
  tanggalLahir: string;
  jenisKelamin: string | null;
  alamat: string | null;
  kontak: string | null;
  jenisPasien: string;
  alergiStatus: StatusInfo;
  alergi: string | null;
  riwayatPenyakitStatus: StatusInfo;
  riwayatPenyakit: string | null;
  revisi: number;
};

export type TindakLanjutLalu = {
  pemeriksaanId: string;
  waktuKunjungan: string;
  status: StatusPemeriksaan;
  tidakAda: boolean;
  instruksi: string | null;
  tanggalKontrol: string | null;
};

export type DataWorkspace = {
  id: string;
  status: StatusPemeriksaan;
  nomorKunjungan: number;
  revisi: number;
  disimpanAt: string;
  isi: IsiWorkspace;
  pasien: PasienWorkspace;
  dokter: { nama: string; str: string | null; sip: string | null };
  zona: ZonaPraktik;
  sumberIcd: { nama: string; versi: string; sintetis: boolean } | null;
  tindakLanjutSebelumnya: TindakLanjutLalu[];
  odontogram: DataOdontogram;
  kamusKondisi: KondisiGigi[];
  odontogramLalu: OdontogramLalu[];
  consent: DataConsent[];
  tabAwal: string;
};

export function keInputDraf(isi: IsiWorkspace): DrafInput {
  return {
    waktuKunjungan: isi.waktuKunjungan,
    subjektif: isi.subjektif,
    objektif: isi.objektif,
    rencanaPerawatan: isi.rencanaPerawatan,
    riwayatDikonfirmasi: isi.riwayatDikonfirmasi,
    diagnosis: isi.diagnosis.map((d) => ({ icdId: d.icdId, peran: d.peran })),
    tindakLanjut: {
      tidakAda: isi.tindakLanjut.tidakAda,
      instruksi: isi.tindakLanjut.instruksi,
      tanggalKontrol: isi.tindakLanjut.tanggalKontrol,
    },
  };
}
