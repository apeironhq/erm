import { notFound } from "next/navigation";
import type { DataWorkspace, DiagnosisItem } from "@/components/rekam-medis/tipe";
import { Workspace } from "@/components/rekam-medis/workspace";
import { ZONA_DEFAULT } from "@/lib/time";
import { db } from "@/server/db";
import { ambilWorkspace, catatBukaPemeriksaan, sumberIcdAktif } from "@/server/pemeriksaan/service";
import { daftarConsent } from "@/server/consent/service";
import { pengesahanTemplateConsent } from "@/server/consent/template";
import { ambilOdontogram, kamusKondisi, riwayatOdontogram } from "@/server/pemeriksaan/odontogram";
import { daftarMasterTindakan } from "@/server/master/tindakan";
import { ambilPembayaran } from "@/server/pembayaran/service";
import { profilPraktik } from "@/server/profil";

export const dynamic = "force-dynamic";

const TAB = ["identitas", "anamnesis", "odontogram", "consent", "tindak-lanjut", "tindakan"];

export default async function WorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab } = await searchParams;
  const w = await ambilWorkspace(id);
  if (!w) notFound();
  const v = w.versiTampil;
  const [profil, sumber, odontogram, kamus, odontogramLalu, consent, masterTindakan, bayar, templateConsent] =
    await Promise.all([
      profilPraktik(),
      sumberIcdAktif(),
      ambilOdontogram(v.id),
      kamusKondisi(),
      riwayatOdontogram(w.pasien.id, w.id),
      daftarConsent(w.id),
      daftarMasterTindakan(),
      ambilPembayaran(w.id),
      pengesahanTemplateConsent(),
    ]);
  await catatBukaPemeriksaan(w.id);
  const infoVersi = (x: (typeof w.versi)[number]) => ({
    id: x.id,
    nomor: x.nomorVersi,
    jenis: x.jenis,
    status: x.status,
    disahkanAt: x.disahkanAt?.toISOString() ?? null,
    koreksiAlasan: x.koreksiAlasan,
    dibuatAt: x.createdAt.toISOString(),
  });
  const dariReferensi = v.diagnosis.flatMap((d) =>
    d.icdSumberId !== null && d.icdKode !== null ? [{ sumberId: d.icdSumberId, kode: d.icdKode }] : [],
  );
  const referensi = dariReferensi.length
    ? await db.icd10.findMany({ where: { OR: dariReferensi }, select: { id: true, sumberId: true, kode: true } })
    : [];
  const petaRef = new Map(referensi.map((r) => [`${r.sumberId}|${r.kode}`, r.id]));
  const diagnosis = v.diagnosis.map((d): DiagnosisItem => {
    if (d.icdSumberId === null) return { kunci: d.id, icdId: null, kode: d.icdKode, nama: d.icdNama, peran: d.peran };
    const icdId = petaRef.get(`${d.icdSumberId}|${d.icdKode}`);
    if (!icdId) throw new Error("Referensi diagnosis tidak ditemukan");
    return { kunci: `ref:${icdId}`, icdId, kode: d.icdKode, nama: d.icdNama, peran: d.peran };
  });

  const data: DataWorkspace = {
    id: w.id,
    status: w.status,
    nomorKunjungan: w.nomorKunjungan,
    revisi: v.revisi,
    disimpanAt: v.updatedAt.toISOString(),
    isi: {
      waktuKunjungan: w.waktuKunjungan.toISOString(),
      subjektif: v.subjektif ?? "",
      objektif: v.objektif ?? "",
      rencanaPerawatan: v.rencanaPerawatan ?? "",
      riwayatDikonfirmasi: !!v.riwayatDikonfirmasiAt,
      diagnosis,
      tindakLanjut: {
        tidakAda: v.tindakLanjut?.tidakAda ?? false,
        instruksi: v.tindakLanjut?.instruksi ?? "",
        tanggalKontrol: v.tindakLanjut?.tanggalKontrol ?? "",
      },
      tindakan: v.tindakan.map((t) => ({
        kunci: t.kunci,
        masterTindakanId: t.masterTindakanId,
        nama: t.nama,
        jumlah: String(t.jumlah),
        gigiFdi: t.gigiFdi ? String(t.gigiFdi) : "",
        memerlukanConsent: t.memerlukanConsent,
      })),
    },
    pasien: {
      id: w.pasien.id,
      nama: w.pasien.nama,
      nomorRm: w.pasien.nomorRm,
      nik: w.pasien.nik,
      tempatLahir: w.pasien.tempatLahir,
      tanggalLahir: w.pasien.tanggalLahir,
      jenisKelamin: w.pasien.jenisKelamin,
      alamat: w.pasien.alamat,
      kontak: w.pasien.kontak,
      jenisPasien: w.pasien.jenisPasien.nama,
      alergiStatus: w.pasien.alergiStatus,
      alergi: w.pasien.alergi,
      riwayatPenyakitStatus: w.pasien.riwayatPenyakitStatus,
      riwayatPenyakit: w.pasien.riwayatPenyakit,
      revisi: w.pasien.revisi,
    },
    dokter: { nama: profil?.namaDokter ?? "—", str: profil?.str ?? null, sip: profil?.sip ?? null },
    zona: profil?.zonaWaktu ?? ZONA_DEFAULT,
    templateConsent,
    sumberIcd: sumber ? { nama: sumber.nama, versi: sumber.versi, sintetis: sumber.sintetis } : null,
    tindakLanjutSebelumnya: w.tindakLanjutSebelumnya.map((t) => ({
      ...t,
      waktuKunjungan: t.waktuKunjungan.toISOString(),
    })),
    odontogram,
    kamusKondisi: kamus,
    odontogramLalu,
    consent,
    tabAwal: tab && TAB.includes(tab) ? tab : "identitas",
    versi: infoVersi(w.versi.find((x) => x.id === v.id)!),
    daftarVersi: w.versi.map(infoVersi),
    batal: w.status === "BATAL" ? { alasan: w.batalAlasan ?? "", at: w.batalAt?.toISOString() ?? "" } : null,
    masterTindakan,
    pembayaran: bayar.pembayaran,
    riwayatPembayaran: bayar.riwayat,
  };

  return <Workspace key={`${v.id}-${v.status}-${w.status}`} data={data} />;
}
