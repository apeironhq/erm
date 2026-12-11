import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DialogPembaruan } from "@/components/pembaruan/dialog-pembaruan";
import { PeringatanDiskKritis } from "@/components/shell/peringatan-disk";
import { SessionGuard } from "@/components/shell/session-guard";
import { Shortcuts } from "@/components/shell/shortcuts";
import { Sidebar } from "@/components/shell/sidebar";
import { StatusBar } from "@/components/shell/status-bar";
import { TopBar } from "@/components/shell/top-bar";
import { appVersion, devToolsEnabled } from "@/lib/env";
import { wajibAktif } from "@/server/auth/guard";
import { ruangDiskKritis, ruangDiskRendah } from "@/lib/backup";
import { statusBackup } from "@/server/backup/service";
import { ruangDiskData } from "@/server/main-bridge";
import { profilPraktik } from "@/server/profil";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const sesi = await wajibAktif();
  const profil = await profilPraktik();
  if (!profil) redirect("/setup");
  const [backup, disk] = await Promise.all([
    statusBackup().catch(() => ({ terlambat: false })),
    ruangDiskData().catch(() => null),
  ]);
  const store = await cookies();
  const collapsed = store.get("bd_sidebar")?.value === "1";
  return (
    <div className="flex h-dvh">
      <Sidebar initialCollapsed={collapsed} devTools={devToolsEnabled()} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar dokter={profil.namaDokter} praktik={profil.namaPraktik} />
        <main id="konten" className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
          <div className="flex min-h-full w-full flex-col px-5 pt-6 pb-10 lg:px-8 2xl:px-10">{children}</div>
        </main>
        <StatusBar
          version={appVersion()}
          backupTerlambat={backup.terlambat}
          diskRendah={disk && ruangDiskRendah(disk.bebas) ? disk : null}
        />
      </div>
      <SessionGuard idleMenit={sesi.idleMenit} />
      <Shortcuts />
      <DialogPembaruan />
      {disk && ruangDiskKritis(disk.bebas) && <PeringatanDiskKritis drive={disk.drive} bebas={disk.bebas} />}
    </div>
  );
}
