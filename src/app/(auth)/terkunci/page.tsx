import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth/auth-panel";
import { statusAuth } from "@/server/auth/guard";
import { profilPraktik } from "@/server/profil";
import { FormBukaKunci } from "./form";

export const dynamic = "force-dynamic";

export default async function TerkunciPage() {
  const s = await statusAuth();
  if (s.status === "belum-setup") redirect("/setup");
  if (s.status === "tidak-ada") redirect("/login");
  if (s.status === "aktif") redirect("/dashboard");
  const profil = await profilPraktik();
  return (
    <AuthPanel
      title="Sesi terkunci"
      description={
        profil?.namaDokter
          ? `Masukkan kata sandi ${profil.namaDokter} untuk melanjutkan`
          : "Masukkan kata sandi untuk melanjutkan"
      }
      footer={<p>Draf yang sudah tersimpan tetap aman selama sesi terkunci.</p>}
    >
      <FormBukaKunci />
    </AuthPanel>
  );
}
