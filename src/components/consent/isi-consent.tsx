import { HeartHandshake, Route, Stethoscope, Target, TriangleAlert, type LucideIcon } from "lucide-react";
import type { IsiConsent } from "@/lib/consent";
import { cn } from "@/lib/cn";

const BAGIAN: { kunci: "indikasi" | "manfaat" | "risiko" | "alternatif"; judul: string; ikon: LucideIcon }[] = [
  { kunci: "indikasi", judul: "Indikasi dan tujuan", ikon: Target },
  { kunci: "manfaat", judul: "Manfaat", ikon: HeartHandshake },
  { kunci: "risiko", judul: "Risiko", ikon: TriangleAlert },
  { kunci: "alternatif", judul: "Alternatif", ikon: Route },
];

function BarisBesar({ ikon: Ikon, judul, children }: { ikon: LucideIcon; judul: string; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-[40px_minmax(0,1fr)] gap-x-4 py-5 first:pt-0 last:pb-0">
      <span className="flex size-10 items-center justify-center rounded-[12px] bg-surface-subtle text-muted-foreground">
        <Ikon aria-hidden className="size-[18px]" strokeWidth={1.6} />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-body font-medium text-muted-foreground">{judul}</h2>
        <div className="text-[18px] leading-[28px] text-foreground">{children}</div>
      </div>
    </section>
  );
}

export function IsiPenjelasan({ isi, besar }: { isi: IsiConsent; besar?: boolean }) {
  if (besar)
    return (
      <div className="flex flex-col divide-y divide-border">
        <BarisBesar ikon={Stethoscope} judul={isi.tindakan.length > 1 ? "Tindakan yang dijelaskan" : "Tindakan"}>
          {isi.tindakan.length > 1 ? (
            <ul className="flex flex-col gap-1">
              {isi.tindakan.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          ) : (
            <p className="font-medium">{isi.tindakan[0]}</p>
          )}
        </BarisBesar>
        {BAGIAN.map((b) =>
          isi[b.kunci] ? (
            <BarisBesar key={b.kunci} ikon={b.ikon} judul={b.judul}>
              <p className="whitespace-pre-wrap">{isi[b.kunci]}</p>
            </BarisBesar>
          ) : null,
        )}
      </div>
    );
  return (
    <div className={cn("flex flex-col gap-3")}>
      <section>
        <h4 className="text-body font-semibold">Tindakan</h4>
        <ul className="mt-1 list-disc pl-5 text-body">
          {isi.tindakan.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>
      {BAGIAN.map((b) =>
        isi[b.kunci] ? (
          <section key={b.kunci}>
            <h4 className="text-body font-semibold">{b.judul}</h4>
            <p className="mt-1 text-body whitespace-pre-wrap text-muted-foreground">{isi[b.kunci]}</p>
          </section>
        ) : null,
      )}
    </div>
  );
}
