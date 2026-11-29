import "server-only";
import { DomainError } from "@/lib/errors";
import type { Logo } from "./auth/service";

const MAKS = 512 * 1024;
const MIME = new Set(["image/png", "image/jpeg", "image/webp"]);

function cocokSignature(buf: Buffer, mime: string) {
  if (mime === "image/png")
    return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mime === "image/jpeg") return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === "image/webp")
    return buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  return false;
}

export async function bacaLogo(file: FormDataEntryValue | null): Promise<Logo | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (!MIME.has(file.type))
    throw new DomainError("VALIDASI", "Logo harus PNG, JPG, atau WEBP.", { logo: "Format harus PNG, JPG, atau WEBP" });
  if (file.size > MAKS)
    throw new DomainError("VALIDASI", "Ukuran logo maksimal 512 KB.", { logo: "Ukuran maksimal 512 KB" });
  const data = Buffer.from(await file.arrayBuffer());
  if (!cocokSignature(data, file.type))
    throw new DomainError("VALIDASI", "Berkas logo tidak dikenali.", { logo: "Berkas gambar tidak valid" });
  return { data, mime: file.type };
}
