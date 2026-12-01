import { HalamanDetailPasien } from "@/components/pasien/halaman-detail";

export const dynamic = "force-dynamic";

export default async function DetailPasienPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <HalamanDetailPasien id={id} />;
}
