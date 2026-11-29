import { PageHeader } from "@/components/shell/page-header";
import { ModulePending } from "@/components/shell/module-pending";

export default function MasterPage() {
  return (
    <>
      <PageHeader title="Data Master" description="Referensi ICD-10 dan tindakan." />
      <ModulePending modul="Data Master" tahap="T8" />
    </>
  );
}
