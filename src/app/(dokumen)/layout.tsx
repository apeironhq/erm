import "./dokumen.css";
import { wajibAktif } from "@/server/auth/guard";

export const dynamic = "force-dynamic";

export default async function LayoutDokumen({ children }: { children: React.ReactNode }) {
  await wajibAktif();
  return children;
}
