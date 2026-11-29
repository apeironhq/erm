import { PageHeader } from "@/components/shell/page-header";
import { ModulePending } from "@/components/shell/module-pending";
import { formatHariTanggal, ZONA_DEFAULT } from "@/lib/time";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" description={formatHariTanggal(new Date(), ZONA_DEFAULT)} />
      <ModulePending modul="Ringkasan aktivitas" tahap="T8" />
    </>
  );
}
