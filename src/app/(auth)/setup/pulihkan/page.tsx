import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth/auth-panel";
import { PanelRestore } from "@/components/backup/panel-restore";
import { sudahSetup } from "@/server/auth/service";
import { aksiBatalRestoreAwal, aksiSiapkanRestoreAwal, aksiTerapkanRestoreAwal } from "./actions";

export const dynamic = "force-dynamic";

async function terapkan(_password: string, konfirmasi: string) {
  "use server";
  return aksiTerapkanRestoreAwal(konfirmasi);
}

export default async function PulihkanAwalPage() {
  if (await sudahSetup()) redirect("/login");
  return (
    <AuthPanel
      width="md"
      title="Pulihkan data dari backup"
      description="Gunakan berkas backup BrinaDental dan kata sandi backup dari komputer asal."
      footer={
        <Link href="/setup" className="font-medium text-primary-text hover:underline">
          Kembali ke setup awal
        </Link>
      }
    >
      <PanelRestore mode="setup" siapkan={aksiSiapkanRestoreAwal} batal={aksiBatalRestoreAwal} terapkan={terapkan} />
    </AuthPanel>
  );
}
