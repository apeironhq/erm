import { FileQuestion, LayoutGrid } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";

/** Pengganti halaman 404 bawaan Next.js (berbahasa Inggris) agar seragam dengan tampilan aplikasi. */
export function TidakDitemukan() {
  return (
    <div className="rounded-panel border border-border bg-surface">
      <EmptyState
        icon={FileQuestion}
        title="Halaman tidak ditemukan"
        description="Data yang dicari mungkin sudah tidak ada atau alamatnya tidak lengkap."
        action={
          <Button asChild variant="primary">
            <Link href="/dashboard">
              <LayoutGrid aria-hidden /> Kembali ke dashboard
            </Link>
          </Button>
        }
      />
    </div>
  );
}
