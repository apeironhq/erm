import { MasterTabs } from "@/components/master/master-tabs";
import { PageHeader } from "@/components/shell/page-header";
import { isZonaPraktik, ZONA_DEFAULT } from "@/lib/time";
import { daftarSumberIcd } from "@/server/icd10/importer";
import { daftarJenisPasien, daftarSemuaKondisi, daftarSemuaTindakan } from "@/server/master/service";
import { profilPraktik } from "@/server/profil";

export const dynamic = "force-dynamic";

const TAB = ["icd10", "tindakan", "kondisi", "jenis-pasien"];

export default async function MasterPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const [tindakan, kondisi, jenisPasien, sumberIcd, profil] = await Promise.all([
    daftarSemuaTindakan(),
    daftarSemuaKondisi(),
    daftarJenisPasien(),
    daftarSumberIcd(),
    profilPraktik(),
  ]);
  const zona = isZonaPraktik(profil?.zonaWaktu) ? profil.zonaWaktu : ZONA_DEFAULT;
  return (
    <>
      <PageHeader
        title="Data Master"
        description="Daftar diagnosis, tindakan, kamus kondisi gigi, dan jenis pasien. Perubahan tidak menulis ulang catatan lama."
      />
      <MasterTabs
        data={{ tindakan, kondisi, jenisPasien, sumberIcd }}
        zona={zona}
        tabAwal={tab && TAB.includes(tab) ? tab : "icd10"}
      />
    </>
  );
}
