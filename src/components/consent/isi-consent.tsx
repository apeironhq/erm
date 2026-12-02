import { HeartHandshake, Route, Stethoscope, Target, TriangleAlert, type LucideIcon } from "lucide-react";
import type { IsiConsent } from "@/lib/consent";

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
    <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
      <BarisRingkas ikon={Stethoscope} judul="Tindakan" lebar>
        {isi.tindakan.join(", ")}
      </BarisRingkas>
      {BAGIAN.map((b) =>
        isi[b.kunci] ? (
          <BarisRingkas key={b.kunci} ikon={b.ikon} judul={b.judul}>
            <span className="whitespace-pre-wrap">{isi[b.kunci]}</span>
          </BarisRingkas>
        ) : null,
      )}
    </div>
  );
}

function BarisRingkas({
  ikon: Ikon,
  judul,
  lebar,
  children,
}: {
  ikon: LucideIcon;
  judul: string;
  lebar?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={`grid grid-cols-[16px_minmax(0,1fr)] content-start gap-x-2.5${lebar ? " md:col-span-2" : ""}`}>
      <Ikon aria-hidden className="mt-0.5 size-4 text-muted-foreground" strokeWidth={1.6} />
      <h4 className="text-caption font-medium text-muted-foreground">{judul}</h4>
      <p className="col-start-2 mt-0.5 text-body text-foreground">{children}</p>
    </section>
  );
}
