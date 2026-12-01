import { HalamanDaftarPasien, type ParamDaftarPasien } from "@/components/pasien/halaman-daftar";

export const dynamic = "force-dynamic";

export default async function PasienPage({ searchParams }: { searchParams: Promise<ParamDaftarPasien> }) {
  return <HalamanDaftarPasien sp={await searchParams} />;
}
