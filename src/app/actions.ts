"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/server/db";

export async function tambahCatatan(formData: FormData) {
  const isi = String(formData.get("isi") ?? "").trim().slice(0, 500);
  if (!isi) return;
  await db.spikeCatatan.create({ data: { isi } });
  revalidatePath("/");
}
