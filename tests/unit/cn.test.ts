import { describe, expect, it } from "vitest";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";

describe("penggabungan kelas", () => {
  it("ukuran teks kustom tidak menghapus warna teks", () => {
    expect(cn("text-primary-on", "text-body")).toBe("text-primary-on text-body");
    expect(cn("text-body", "text-caption")).toBe("text-caption");
    expect(cn("text-foreground", "text-danger")).toBe("text-danger");
  });

  it("tombol utama mempertahankan warna teks di semua ukuran", () => {
    for (const size of ["sm", "md", "lg"] as const) {
      expect(buttonVariants({ variant: "primary", size })).toContain("text-primary-on");
    }
  });

  it("radius kustom digabung dengan benar", () => {
    expect(cn("rounded-field", "rounded-full")).toBe("rounded-full");
  });
});
