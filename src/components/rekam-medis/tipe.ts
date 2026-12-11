import type { StatusTemplateConsent } from "@/lib/consent";
import type { StatusInfo } from "@/lib/schemas/pasien";
import type { DrafInput, StatusPemeriksaan } from "@/lib/schemas/pemeriksaan";
import type { ZonaPraktik } from "@/lib/time";
import type { DataConsent } from "@/server/consent/service";
import type { MasterTindakanItem } from "@/server/master/tindakan";
import type { DataPembayaran, RevisiPembayaran } from "@/server/pembayaran/service";
import type { DataOdontogram, KondisiGigi, OdontogramLalu } from "@/server/pemeriksaan/odontogram";

export type DiagnosisItem = {
  /** Kunci tampilan; diagnosis manual tidak punya id referensi. */
  kunci: string;
  /** Null untuk diagnosis yang ditulis manual oleh dokter. */
  icdId: number | null;
  kode: string | null;
  nama: string;
  peran: "UTAMA" | "SEKUNDER";
};

export type TindakanWorkspace = {
  kunci: string;
  masterTindakanId: number | null;
  nama: string;
  jumlah: string;
  gigiFdi: string;
  memerlukanConsent: boolean | null;
};

export type IsiWorkspace = {
  waktuKunjungan: string;
  subjektif: string;
  objektif: string;
  rencanaPerawatan: string;
  riwayatDikonfirmasi: boolean;
  diagnosis: DiagnosisItem[];
  tindakLanjut: { tidakAda: boolean; instruksi: string; tanggalKontrol: string };
  tindakan: TindakanWorkspace[];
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
  templateConsent: StatusTemplateConsent;
  sumberIcd: { nama: string; versi: string; sintetis: boolean } | null;
  tindakLanjutSebelumnya: TindakLanjutLalu[];
  odontogram: DataOdontogram;
  kamusKondisi: KondisiGigi[];
  odontogramLalu: OdontogramLalu[];
  consent: DataConsent[];
  tabAwal: string;
  versi: VersiInfo;
  daftarVersi: VersiInfo[];
  batal: { alasan: string; at: string } | null;
  masterTindakan: MasterTindakanItem[];
  pembayaran: DataPembayaran | null;
  riwayatPembayaran: RevisiPembayaran[];
};

export type VersiInfo = {
  id: string;
  nomor: number;
  jenis: "AWAL" | "KOREKSI";
  status: "DRAF" | "DISAHKAN" | "DIGANTIKAN" | "DIBUANG";
  disahkanAt: string | null;
  koreksiAlasan: string | null;
  dibuatAt: string;
};

export function keInputDraf(isi: IsiWorkspace): DrafInput {
  return {
    waktuKunjungan: isi.waktuKunjungan,
    subjektif: isi.subjektif,
    objektif: isi.objektif,
    rencanaPerawatan: isi.rencanaPerawatan,
    riwayatDikonfirmasi: isi.riwayatDikonfirmasi,
    diagnosis: isi.diagnosis.map((d) =>
      d.icdId === null
        ? { icdId: null, kode: d.kode ?? "", nama: d.nama, peran: d.peran }
        : { icdId: d.icdId, peran: d.peran },
    ),
    tindakLanjut: {
      tidakAda: isi.tindakLanjut.tidakAda,
      instruksi: isi.tindakLanjut.instruksi,
      tanggalKontrol: isi.tindakLanjut.tanggalKontrol,
    },
    tindakan: isi.tindakan.map((t) => ({
      kunci: t.kunci,
      masterTindakanId: t.masterTindakanId,
      nama: t.nama,
      jumlah: t.jumlah,
      gigiFdi: t.gigiFdi,
      memerlukanConsent: t.memerlukanConsent,
    })),
  };
}
