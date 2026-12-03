import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DokumenConsent, DokumenPasien, DokumenPemeriksaan } from "@/components/dokumen/dokumen";
import { isIdDokumen, isJenisDokumen, JENIS_DOKUMEN } from "@/lib/dokumen";
import { DokumenKuitansi } from "@/components/dokumen/kuitansi";
import { DokumenLaporan } from "@/components/dokumen/laporan";
import { DokumenSalinan } from "@/components/dokumen/salinan";
import { isUkuranKertas } from "@/lib/kuitansi";
import {
  kop,
  muatDokumenConsent,
  muatDokumenKuitansi,
  muatDokumenPasien,
  muatDokumenPemeriksaan,
  muatSalinanRekamMedis,
} from "@/server/dokumen";
import { muatLaporan } from "@/server/ekspor/laporan";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dokumen BrinaDental ERM" };

export default async function HalamanDokumen({
  params,
  searchParams,
}: {
  params: Promise<{ jenis: string; id: string }>;
  searchParams: Promise<{ versi?: string; ukuran?: string }>;
}) {
  const { jenis, id } = await params;
  const { versi, ukuran } = await searchParams;
  if (!isJenisDokumen(jenis) || !isIdDokumen(id)) notFound();
  const nomorVersi = versi && /^[0-9]{1,3}$/.test(versi) ? Number(versi) : null;
  const dicetak = new Date();
  const cakupan = JENIS_DOKUMEN[jenis].cakupan;

  if (cakupan === "laporan") {
    const [data, k] = await Promise.all([muatLaporan(id), kop()]);
    if (!data || !k) notFound();
    return <DokumenLaporan data={data} kop={k} dicetak={dicetak} />;
  }
  if (jenis === "salinan") {
    const data = await muatSalinanRekamMedis(id);
    if (!data) notFound();
    return <DokumenSalinan data={data} dicetak={dicetak} />;
  }
  if (cakupan === "pasien") {
    const data = await muatDokumenPasien(id);
    if (!data) notFound();
    return <DokumenPasien jenis={jenis as "identitas" | "riwayat"} data={data} dicetak={dicetak} />;
  }
  if (cakupan === "consent") {
    const data = await muatDokumenConsent(id);
    if (!data) notFound();
    return <DokumenConsent data={data} consentId={id} dicetak={dicetak} />;
  }
  if (jenis === "pembayaran") {
    const data = await muatDokumenKuitansi(id);
    if (!data) notFound();
    return <DokumenKuitansi data={data} ukuran={isUkuranKertas(ukuran) ? ukuran : "a4"} dicetak={dicetak} />;
  }
  const data = await muatDokumenPemeriksaan(id, nomorVersi);
  // Kunjungan batal hanya punya rekam medis bertanda dibatalkan (R-02).
  if (!data || (jenis !== "rekam-medis" && data.d.pemeriksaan.status === "BATAL")) notFound();
  return <DokumenPemeriksaan jenis={jenis} data={data} dicetak={dicetak} />;
}
