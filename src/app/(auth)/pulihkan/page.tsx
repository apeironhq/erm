import { redirect } from "next/navigation";
import { statusAuth } from "@/server/auth/guard";
import { Pemulihan } from "./form";

export const dynamic = "force-dynamic";

export default async function PulihkanPage() {
  const s = await statusAuth();
  if (s.status === "belum-setup") redirect("/setup");
  return <Pemulihan />;
}
