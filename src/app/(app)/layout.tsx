import { cookies } from "next/headers";
import { Sidebar } from "@/components/shell/sidebar";
import { StatusBar } from "@/components/shell/status-bar";
import { TitleBar } from "@/components/shell/title-bar";
import { appVersion, devToolsEnabled } from "@/lib/env";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  const collapsed = store.get("bd_sidebar")?.value === "1";
  return (
    <div className="flex h-dvh flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar initialCollapsed={collapsed} devTools={devToolsEnabled()} />
        <main id="konten" className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden">
          <div className="mx-auto w-full max-w-[1440px] px-4 py-6 lg:px-6">{children}</div>
        </main>
      </div>
      <StatusBar version={appVersion()} />
    </div>
  );
}
