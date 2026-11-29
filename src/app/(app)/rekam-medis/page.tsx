import { PageHeader } from "@/components/shell/page-header";
import { ModulePending } from "@/components/shell/module-pending";

export default function RekamMedisPage() {
  return (
    <>
      <PageHeader title="Rekam Medis" description="Pemeriksaan, draf, dan finalisasi rekam medis." />
      <ModulePending modul="Rekam Medis" tahap="T4" />
    </>
  );
}
