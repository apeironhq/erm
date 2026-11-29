export const WARNA: Record<string, string> = {
  merah: "var(--danger)",
  biru: "var(--info)",
  hijau: "var(--success)",
  kuning: "var(--warning)",
  netral: "var(--neutral)",
};

export const POLA_PERMUKAAN = ["isi", "arsir", "titik", "kotak"] as const;

export function idPola(simbol: string, warna: string) {
  return `pola-${simbol}-${warna}`;
}

export function isiPermukaan(simbol: string, warna: string) {
  return simbol === "isi" ? (WARNA[warna] ?? WARNA.netral) : `url(#${idPola(simbol, warna)})`;
}

export function DefinisiPola({ kombinasi }: { kombinasi: { simbol: string; warna: string }[] }) {
  const unik = [
    ...new Map(kombinasi.filter((k) => k.simbol !== "isi").map((k) => [idPola(k.simbol, k.warna), k])).values(),
  ];
  return (
    <defs>
      {unik.map(({ simbol, warna }) => {
        const c = WARNA[warna] ?? WARNA.netral;
        return (
          <pattern
            key={idPola(simbol, warna)}
            id={idPola(simbol, warna)}
            width="5"
            height="5"
            patternUnits="userSpaceOnUse"
          >
            {simbol === "arsir" && <path d="M-1,1 l2,-2 M0,5 l5,-5 M4,6 l2,-2" stroke={c} strokeWidth="1.4" />}
            {simbol === "titik" && <circle cx="2.5" cy="2.5" r="1.2" fill={c} />}
            {simbol === "kotak" && <path d="M0,2.5 h5 M2.5,0 v5" stroke={c} strokeWidth="1.1" />}
          </pattern>
        );
      })}
    </defs>
  );
}

export function ContohSimbol({
  simbol,
  warna,
  cakupan,
}: {
  simbol: string;
  warna: string;
  cakupan: "GIGI" | "PERMUKAAN";
}) {
  const c = WARNA[warna] ?? WARNA.netral;
  return (
    <svg viewBox="0 0 20 20" className="size-5 shrink-0" aria-hidden>
      <DefinisiPola kombinasi={[{ simbol, warna }]} />
      <rect
        x="2"
        y="2"
        width="16"
        height="16"
        rx="2"
        fill={cakupan === "PERMUKAAN" ? isiPermukaan(simbol, warna) : "none"}
        stroke="var(--control-border)"
      />
      {cakupan === "GIGI" && simbol === "silang" && <path d="M3,3 L17,17 M17,3 L3,17" stroke={c} strokeWidth="2" />}
      {cakupan === "GIGI" && simbol === "lingkaran" && (
        <circle cx="10" cy="10" r="8.5" fill="none" stroke={c} strokeWidth="2" />
      )}
      {cakupan === "GIGI" && simbol === "segitiga" && (
        <path d="M10,3 L17,16 L3,16 Z" fill="none" stroke={c} strokeWidth="2" />
      )}
    </svg>
  );
}

export function SimbolGigi({
  simbol,
  warna,
  x,
  y,
  ukuran,
}: {
  simbol: string;
  warna: string;
  x: number;
  y: number;
  ukuran: number;
}) {
  const c = WARNA[warna] ?? WARNA.netral;
  const p = 2;
  if (simbol === "silang") {
    return (
      <path
        d={`M${x + p},${y + p} L${x + ukuran - p},${y + ukuran - p} M${x + ukuran - p},${y + p} L${x + p},${y + ukuran - p}`}
        stroke={c}
        strokeWidth="2.5"
      />
    );
  }
  if (simbol === "lingkaran") {
    return (
      <circle cx={x + ukuran / 2} cy={y + ukuran / 2} r={ukuran / 2 + 2} fill="none" stroke={c} strokeWidth="2.2" />
    );
  }
  return (
    <path
      d={`M${x + ukuran / 2},${y - 3} L${x + ukuran + 2},${y + ukuran + 1} L${x - 2},${y + ukuran + 1} Z`}
      fill="none"
      stroke={c}
      strokeWidth="2"
    />
  );
}
