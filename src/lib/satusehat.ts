export const SISTEM = {
  nik: "https://fhir.kemkes.go.id/id/nik",
  ihs: "https://fhir.kemkes.go.id/id/ihs-number",
  icd10: "http://hl7.org/fhir/sid/icd-10",
  icd9cm: "http://hl7.org/fhir/sid/icd-9-cm",
  actCode: "http://terminology.hl7.org/CodeSystem/v3-ActCode",
  participationType: "http://terminology.hl7.org/CodeSystem/v3-ParticipationType",
  conditionClinical: "http://terminology.hl7.org/CodeSystem/condition-clinical",
  conditionCategory: "http://terminology.hl7.org/CodeSystem/condition-category",
  diagnosisRole: "http://terminology.hl7.org/CodeSystem/diagnosis-role",
} as const;

export const identifierSistem = (resource: "encounter" | "condition" | "procedure", organizationId: string) =>
  `http://sys-ids.kemkes.go.id/${resource}/${organizationId}`;

export type Lingkungan = "SANDBOX" | "PRODUCTION";

export const ALAMAT: Record<Lingkungan, { oauth: string; fhir: string }> = {
  SANDBOX: {
    oauth: "https://api-satusehat-stg.dto.kemkes.go.id/oauth2/v1",
    fhir: "https://api-satusehat-stg.dto.kemkes.go.id/fhir-r4/v1",
  },
  PRODUCTION: {
    oauth: "https://api-satusehat.kemkes.go.id/oauth2/v1",
    fhir: "https://api-satusehat.kemkes.go.id/fhir-r4/v1",
  },
};

export type DataKunjungan = {
  pemeriksaanId: string;
  organizationId: string;
  lokasiId: string;
  mulai: Date;
  selesai: Date;
  pasien: { ihs: string; nama: string };
  dokter: { ihs: string; nama: string };
};

const waktu = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "+00:00");

export function petaEncounter(
  d: DataKunjungan,
  o: { id?: string; status: "in-progress" | "finished"; diagnosis: { conditionId: string; nama: string }[] },
) {
  const mulai = waktu(d.mulai);
  const selesai = waktu(d.selesai);
  const riwayat = [
    { status: "arrived", period: { start: mulai, end: mulai } },
    { status: "in-progress", period: o.status === "finished" ? { start: mulai, end: selesai } : { start: mulai } },
    ...(o.status === "finished" ? [{ status: "finished", period: { start: selesai, end: selesai } }] : []),
  ];
  return {
    resourceType: "Encounter",
    ...(o.id ? { id: o.id } : {}),
    identifier: [{ system: identifierSistem("encounter", d.organizationId), value: d.pemeriksaanId }],
    status: o.status,
    class: { system: SISTEM.actCode, code: "AMB", display: "ambulatory" },
    subject: { reference: `Patient/${d.pasien.ihs}`, display: d.pasien.nama },
    participant: [
      {
        type: [{ coding: [{ system: SISTEM.participationType, code: "ATND", display: "attender" }] }],
        individual: { reference: `Practitioner/${d.dokter.ihs}`, display: d.dokter.nama },
      },
    ],
    period: o.status === "finished" ? { start: mulai, end: selesai } : { start: mulai },
    location: [{ location: { reference: `Location/${d.lokasiId}` } }],
    statusHistory: riwayat,
    serviceProvider: { reference: `Organization/${d.organizationId}` },
    ...(o.diagnosis.length
      ? {
          diagnosis: o.diagnosis.map((x, i) => ({
            condition: { reference: `Condition/${x.conditionId}`, display: x.nama },
            use: { coding: [{ system: SISTEM.diagnosisRole, code: "DD", display: "Discharge diagnosis" }] },
            rank: i + 1,
          })),
        }
      : {}),
  };
}

export function petaCondition(
  d: DataKunjungan,
  o: { id?: string; identifier: string; encounterId: string; kode: string; nama: string },
) {
  return {
    resourceType: "Condition",
    ...(o.id ? { id: o.id } : {}),
    identifier: [{ system: identifierSistem("condition", d.organizationId), value: o.identifier }],
    clinicalStatus: { coding: [{ system: SISTEM.conditionClinical, code: "active", display: "Active" }] },
    category: [
      {
        coding: [{ system: SISTEM.conditionCategory, code: "encounter-diagnosis", display: "Encounter Diagnosis" }],
      },
    ],
    code: { coding: [{ system: SISTEM.icd10, code: o.kode, display: o.nama }] },
    subject: { reference: `Patient/${d.pasien.ihs}`, display: d.pasien.nama },
    encounter: { reference: `Encounter/${o.encounterId}` },
    recordedDate: waktu(d.selesai),
  };
}

export function petaProcedure(
  d: DataKunjungan,
  o: { id?: string; identifier: string; encounterId: string; kode: string; nama: string },
) {
  return {
    resourceType: "Procedure",
    ...(o.id ? { id: o.id } : {}),
    identifier: [{ system: identifierSistem("procedure", d.organizationId), value: o.identifier }],
    status: "completed",
    code: { coding: [{ system: SISTEM.icd9cm, code: o.kode }], text: o.nama },
    subject: { reference: `Patient/${d.pasien.ihs}`, display: d.pasien.nama },
    encounter: { reference: `Encounter/${o.encounterId}` },
    performedPeriod: { start: waktu(d.mulai), end: waktu(d.selesai) },
    performer: [{ actor: { reference: `Practitioner/${d.dokter.ihs}`, display: d.dokter.nama } }],
  };
}

export type StatusSatusehat =
  "BELUM_DIKONFIGURASI" | "TIDAK_ADA" | "MENUNGGU" | "BERHASIL" | "GAGAL" | "PERLU_TINJAUAN";

export function ringkasStatus(terkonfigurasi: boolean, status: string[]): StatusSatusehat {
  if (!status.length) return terkonfigurasi ? "TIDAK_ADA" : "BELUM_DIKONFIGURASI";
  if (status.includes("PERLU_TINJAUAN")) return "PERLU_TINJAUAN";
  if (status.includes("GAGAL")) return "GAGAL";
  if (!terkonfigurasi) return "BELUM_DIKONFIGURASI";
  if (status.includes("MENUNGGU")) return "MENUNGGU";
  return "BERHASIL";
}

export const LABEL_STATUS_SATUSEHAT: Record<StatusSatusehat, string> = {
  BELUM_DIKONFIGURASI: "SATUSEHAT belum dikonfigurasi",
  TIDAK_ADA: "Belum ada data untuk dikirim",
  MENUNGGU: "Menunggu dikirim ke SATUSEHAT",
  BERHASIL: "Terkirim ke SATUSEHAT",
  GAGAL: "Pengiriman SATUSEHAT gagal",
  PERLU_TINJAUAN: "SATUSEHAT perlu tinjauan",
};

export function jedaUlang(percobaan: number) {
  return Math.min(30_000 * 2 ** Math.max(0, percobaan - 1), 6 * 60 * 60_000);
}

export const BATAS_PERCOBAAN = 8;
