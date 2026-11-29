import { timingSafeEqual } from "node:crypto";

export function tokenInternalSah(header: string | null) {
  const token = process.env.BD_INTERNAL_TOKEN;
  if (!token || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
