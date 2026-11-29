import { Construction } from "lucide-react";
import { EmptyState } from "@/components/ui/feedback";

export function ModulePending({ modul, tahap }: { modul: string; tahap: string }) {
  return (
    <div className="rounded-panel border border-border bg-surface">
      <EmptyState
        icon={Construction}
        title={`${modul} belum tersedia`}
        description={`Modul ini dibangun pada tahap ${tahap}. Belum ada data yang ditampilkan atau disimpan dari halaman ini.`}
      />
    </div>
  );
}
