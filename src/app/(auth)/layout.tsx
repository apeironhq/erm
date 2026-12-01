import { TitleBar } from "@/components/shell/title-bar";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col">
      <TitleBar />
      <main className="relative flex min-h-0 flex-1 overflow-y-auto">
        <div className="relative m-auto w-full px-6 py-6 lg:px-12">{children}</div>
      </main>
    </div>
  );
}
