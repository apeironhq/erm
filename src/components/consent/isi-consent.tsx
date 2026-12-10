import {
  Activity,
  CircleAlert,
  HeartHandshake,
  Route,
  Stethoscope,
  Target,
  TrendingUp,
  TriangleAlert,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { BUTIR_PENJELASAN, type IsiConsent } from "@/lib/consent";

const IKON: Record<(typeof BUTIR_PENJELASAN)[number]["kunci"], LucideIcon> = {
  diagnosis: Activity,
  indikasi: Target,
  tindakan: Stethoscope,
  manfaat: HeartHandshake,
  risiko: TriangleAlert,
  alternatif: Route,
  risikoTidakDilakukan: CircleAlert,
  prognosis: TrendingUp,
  perkiraanBiaya: Wallet,
};

/** Butir penjelasan yang terisi, berurutan seperti formulir persetujuan tindakan kedokteran gigi. */
function butirTerisi(isi: IsiConsent) {
  return BUTIR_PENJELASAN.map((b) => {
    if (b.kunci === "tindakan") {
      if (!isi.tindakan.length && !isi.tataCara) return null;
      return { ...b, isi: null as string | null };
    }
    const nilai = isi[b.kunci];
    return nilai ? { ...b, isi: nilai } : null;
  }).filter((b) => b !== null);
}

function Tindakan({ isi, besar }: { isi: IsiConsent; besar?: boolean }) {
  return (
    <>
      {isi.tindakan.length > 1 ? (
        <ul className="flex flex-col gap-1">
          {isi.tindakan.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      ) : (
        <span className={besar ? "block font-medium" : undefined}>{isi.tindakan[0]}</span>
      )}
      {isi.tataCara && (
        <span className="mt-1 block whitespace-pre-wrap text-muted-foreground">Tata cara: {isi.tataCara}</span>
      )}
    </>
  );
}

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
  const butir = butirTerisi(isi);
  if (besar)
    return (
      <div className="flex flex-col divide-y divide-border">
        {butir.map((b) => (
          <BarisBesar key={b.kunci} ikon={IKON[b.kunci]} judul={b.judul}>
            {b.kunci === "tindakan" ? <Tindakan isi={isi} besar /> : <p className="whitespace-pre-wrap">{b.isi}</p>}
          </BarisBesar>
        ))}
      </div>
    );
  return (
    <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
      {butir.map((b) => (
        <BarisRingkas key={b.kunci} ikon={IKON[b.kunci]} judul={b.judul} lebar={b.kunci === "tindakan"}>
          {b.kunci === "tindakan" ? <Tindakan isi={isi} /> : <span className="whitespace-pre-wrap">{b.isi}</span>}
        </BarisRingkas>
      ))}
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
      <div className="col-start-2 mt-0.5 text-body text-foreground">{children}</div>
    </section>
  );
}
