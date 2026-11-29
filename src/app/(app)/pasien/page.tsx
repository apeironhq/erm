import { PageHeader } from "@/components/shell/page-header";
import { ModulePending } from "@/components/shell/module-pending";

export default function PasienPage() {
  return (
    <>
      <PageHeader title="Data Pasien" description="Identitas dan riwayat kesehatan pasien." />
      <ModulePending modul="Data Pasien" tahap="T3" />
    </>
  );
}
