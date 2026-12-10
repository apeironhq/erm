import { TidakDitemukan } from "@/components/shell/tidak-ditemukan";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-xl">
        <TidakDitemukan />
      </div>
    </main>
  );
}
