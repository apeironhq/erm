import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DialogPembaruan } from "@/components/pembaruan/dialog-pembaruan";
import { SessionGuard } from "@/components/shell/session-guard";
import { Shortcuts } from "@/components/shell/shortcuts";
import { Sidebar } from "@/components/shell/sidebar";
import { StatusBar } from "@/components/shell/status-bar";
import { TitleBar } from "@/components/shell/title-bar";
import { appVersion, devToolsEnabled } from "@/lib/env";
import { wajibAktif } from "@/server/auth/guard";
import { statusBackup } from "@/server/backup/service";
import { profilPraktik } from "@/server/profil";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const sesi = await wajibAktif();
  const profil = await profilPraktik();
  if (!profil) redirect("/setup");
  const backup = await statusBackup().catch(() => ({ terlambat: false }));
  const store = await cookies();
  const collapsed = store.get("bd_sidebar")?.value === "1";
  return (
    <div className="flex h-dvh flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar
          initialCollapsed={collapsed}
          devTools={devToolsEnabled()}
          dokter={profil.namaDokter}
          praktik={profil.namaPraktik}
        />
        <main id="konten" className="relative min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
          <div className="mx-auto w-full max-w-[1440px] px-4 py-6 lg:px-6">{children}</div>
        </main>
      </div>
      <StatusBar version={appVersion()} backupTerlambat={backup.terlambat} />
      <SessionGuard idleMenit={sesi.idleMenit} />
      <Shortcuts />
      <DialogPembaruan />
    </div>
  );
}
