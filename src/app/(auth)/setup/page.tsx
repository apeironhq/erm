import { redirect } from "next/navigation";
import { sudahSetup } from "@/server/auth/service";
import { WizardSetup } from "./wizard";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (await sudahSetup()) redirect("/login");
  return <WizardSetup />;
}
