import type { StatusInfo } from "@/lib/schemas/pasien";

export type NilaiPasien = {
  nama: string;
  nomorRmManual: string;
  nik: string;
  tempatLahir: string;
  tanggalLahir: string;
  jenisKelamin: string;
  alamat: string;
  agama: string;
  pekerjaan: string;
  statusPernikahan: string;
  kontak: string;
  jenisPasienId: string;
  riwayatPenyakitStatus: StatusInfo;
  riwayatPenyakit: string;
  alergiStatus: StatusInfo;
  alergi: string;
};

export const NILAI_KOSONG: Omit<NilaiPasien, "jenisPasienId"> = {
  nama: "",
  nomorRmManual: "",
  nik: "",
  tempatLahir: "",
  tanggalLahir: "",
  jenisKelamin: "",
  alamat: "",
  agama: "",
  pekerjaan: "",
  statusPernikahan: "",
  kontak: "",
  riwayatPenyakitStatus: "BELUM_DIKETAHUI",
  riwayatPenyakit: "",
  alergiStatus: "BELUM_DIKETAHUI",
  alergi: "",
};
