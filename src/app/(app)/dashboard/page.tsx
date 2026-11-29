import { ModulePending } from "@/components/shell/module-pending";
import { PageHeader } from "@/components/shell/page-header";
import { formatHariTanggal, ZONA_DEFAULT } from "@/lib/time";
import { profilPraktik } from "@/server/profil";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const profil = await profilPraktik();
  return (
    <>
      <PageHeader
        title="Dashboard"
        description={
          <>
            {formatHariTanggal(new Date(), profil?.zonaWaktu ?? ZONA_DEFAULT)}
            {profil && <span className="text-muted-foreground"> · {profil.namaDokter}</span>}
          </>
        }
      />
      <ModulePending modul="Ringkasan aktivitas" tahap="T8" />
    </>
  );
}
