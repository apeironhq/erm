import type { IsiConsent } from "@/lib/consent";
import { cn } from "@/lib/cn";

const BAGIAN: { kunci: "indikasi" | "manfaat" | "risiko" | "alternatif"; judul: string }[] = [
  { kunci: "indikasi", judul: "Indikasi dan tujuan" },
  { kunci: "manfaat", judul: "Manfaat" },
  { kunci: "risiko", judul: "Risiko" },
  { kunci: "alternatif", judul: "Alternatif" },
];

export function IsiPenjelasan({ isi, besar }: { isi: IsiConsent; besar?: boolean }) {
  return (
    <div className={cn("flex flex-col", besar ? "gap-6" : "gap-3")}>
      <section>
        <h4 className={cn("font-semibold", besar ? "text-section" : "text-body")}>Tindakan</h4>
        <ul className={cn("mt-1 list-disc pl-5", besar ? "text-[18px] leading-[28px]" : "text-body")}>
          {isi.tindakan.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>
      {BAGIAN.map((b) =>
        isi[b.kunci] ? (
          <section key={b.kunci}>
            <h4 className={cn("font-semibold", besar ? "text-section" : "text-body")}>{b.judul}</h4>
            <p
              className={cn(
                "mt-1 whitespace-pre-wrap",
                besar ? "text-[18px] leading-[28px]" : "text-body text-muted-foreground",
              )}
            >
              {isi[b.kunci]}
            </p>
          </section>
        ) : null,
      )}
    </div>
  );
}
