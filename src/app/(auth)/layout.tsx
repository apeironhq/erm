import { TitleBar } from "@/components/shell/title-bar";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col">
      <TitleBar />
      <main className="relative flex min-h-0 flex-1 overflow-y-auto">
        <div className="m-auto w-full px-4 py-10">{children}</div>
      </main>
    </div>
  );
}
