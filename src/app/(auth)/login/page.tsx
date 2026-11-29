import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth/auth-panel";
import { appVersion } from "@/lib/env";
import { statusAuth } from "@/server/auth/guard";
import { FormMasuk } from "./form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const s = await statusAuth();
  if (s.status === "belum-setup") redirect("/setup");
  if (s.status === "aktif") redirect("/dashboard");
  if (s.status === "terkunci") redirect("/terkunci");
  return (
    <AuthPanel
      title="Selamat datang kembali"
      description="Masuk untuk membuka rekam medis praktik."
      footer={
        <>
          <p>Rekam medis tersimpan secara lokal</p>
          <p className="mt-1 font-mono tabular">v{appVersion()}</p>
        </>
      }
    >
      <FormMasuk />
      <p className="mt-5 text-center text-body">
        <Link href="/pulihkan" className="text-primary-text underline-offset-4 hover:underline">
          Lupa kata sandi?
        </Link>
      </p>
    </AuthPanel>
  );
}
