import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { DomainError } from "@/lib/errors";
import { bacaSesi } from "./session";
import { sudahSetup } from "./service";

export const statusAuth = cache(async () => {
  if (!(await sudahSetup())) return { status: "belum-setup" as const };
  return bacaSesi();
});

export async function wajibAktif() {
  const s = await statusAuth();
  if (s.status === "belum-setup") redirect("/setup");
  if (s.status === "tidak-ada") redirect("/login");
  if (s.status === "terkunci") redirect("/terkunci");
  return s;
}

export async function sesiAksi() {
  const s = await bacaSesi();
  if (s.status !== "aktif") throw new DomainError("TIDAK_DIIZINKAN");
  return s;
}
