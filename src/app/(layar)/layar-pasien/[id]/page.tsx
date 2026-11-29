import { notFound } from "next/navigation";
import { LayarPasien } from "@/components/consent/layar-pasien";
import { isZonaPraktik, ZONA_DEFAULT } from "@/lib/time";
import { wajibLayarPasien } from "@/server/auth/guard";
import { dataLayarPasien } from "@/server/consent/service";

export const dynamic = "force-dynamic";

export default async function HalamanLayarPasien({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await wajibLayarPasien(id);
  const data = await dataLayarPasien(id);
  if (!data) notFound();
  return (
    <LayarPasien
      consent={data.consent}
      namaPasien={data.namaPasien}
      namaDokter={data.namaDokter}
      namaPraktik={data.namaPraktik}
      zona={isZonaPraktik(data.zona) ? data.zona : ZONA_DEFAULT}
    />
  );
}
