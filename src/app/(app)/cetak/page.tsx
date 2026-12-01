import { notFound } from "next/navigation";
import { PratinjauDokumen } from "@/components/dokumen/pratinjau";
import { isIdDokumen, isJenisDokumen, jalurDokumen } from "@/lib/dokumen";
import { infoPratinjau } from "@/server/dokumen";

export const dynamic = "force-dynamic";

export default async function HalamanCetak({
  searchParams,
}: {
  searchParams: Promise<{ jenis?: string; id?: string; versi?: string }>;
}) {
  const sp = await searchParams;
  if (!sp.jenis || !sp.id || !isJenisDokumen(sp.jenis) || !isIdDokumen(sp.id)) notFound();
  const versi = sp.versi && /^[0-9]{1,3}$/.test(sp.versi) ? Number(sp.versi) : null;
  const info = await infoPratinjau(sp.jenis, sp.id, versi);
  if (!info) notFound();
  return (
    <PratinjauDokumen
      jenis={sp.jenis}
      id={sp.id}
      versi={versi}
      jalur={jalurDokumen(sp.jenis, sp.id, versi)}
      info={info}
    />
  );
}
