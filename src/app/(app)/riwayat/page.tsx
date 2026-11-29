import { PageHeader } from "@/components/shell/page-header";
import { ModulePending } from "@/components/shell/module-pending";

export default function RiwayatPage() {
  return (
    <>
      <PageHeader title="Riwayat Pemeriksaan" description="Hasil pemeriksaan terdahulu dari seluruh pasien." />
      <ModulePending modul="Riwayat Pemeriksaan" tahap="T8" />
    </>
  );
}
