import { ZodError } from "zod";
import { DomainError, pesanPengguna } from "./errors";
import { kesalahanField } from "./validation";

export type ActionState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  data?: Record<string, string>;
};

export function gagal(err: unknown): ActionState {
  if (err instanceof ZodError)
    return { error: "Periksa kembali isian yang ditandai.", fieldErrors: kesalahanField(err) };
  if (err instanceof DomainError) return { error: err.message, fieldErrors: err.fields };
  const name = err instanceof Error ? err.name : "Error";
  const message = err instanceof Error ? err.message : String(err);
  console.error(`[aksi] ${name}: ${message.replace(/\s+/g, " ").slice(0, 300)}`);
  return { error: pesanPengguna(err) };
}

export function isRedirect(err: unknown) {
  return (
    typeof err === "object" &&
    err !== null &&
    "digest" in err &&
    String((err as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}
