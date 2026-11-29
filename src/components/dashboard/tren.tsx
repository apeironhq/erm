import { formatTanggalIso } from "@/lib/time";

const W = 640;
const H = 180;
const PAD = { kiri: 32, kanan: 28, atas: 12, bawah: 28 };

export function TrenPemeriksaan({ data }: { data: { hari: string; jumlah: number }[] }) {
  const total = data.reduce((n, d) => n + d.jumlah, 0);
  if (total === 0) {
    return <p className="py-8 text-center text-body text-muted-foreground">Belum ada pemeriksaan untuk periode ini.</p>;
  }
  const maks = Math.max(1, ...data.map((d) => d.jumlah));
  const atas = maks <= 4 ? maks : Math.ceil(maks / 4) * 4;
  const lebar = W - PAD.kiri - PAD.kanan;
  const tinggi = H - PAD.atas - PAD.bawah;
  const x = (i: number) => PAD.kiri + (data.length === 1 ? lebar / 2 : (i / (data.length - 1)) * lebar);
  const y = (v: number) => PAD.atas + tinggi - (v / atas) * tinggi;
  const garis = data.map((d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(d.jumlah).toFixed(1)}`).join(" ");
  const tick =
    atas <= 4 ? Array.from({ length: atas + 1 }, (_, i) => i) : [0, atas / 4, atas / 2, (atas * 3) / 4, atas];
  const awal = data[0].hari;
  const akhir = data[data.length - 1].hari;

  return (
    <figure className="flex flex-col gap-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Jumlah pemeriksaan per hari ${formatTanggalIso(awal, "pendek")} sampai ${formatTanggalIso(akhir, "pendek")}, total ${total}`}
      >
        {tick.map((t) => (
          <g key={t}>
            <line x1={PAD.kiri} x2={W - PAD.kanan} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={1} />
            <text x={PAD.kiri - 8} y={y(t) + 4} textAnchor="end" className="fill-muted-foreground text-[11px] tabular">
              {t}
            </text>
          </g>
        ))}
        {data.map((d, i) =>
          i % 2 === (data.length - 1) % 2 ? (
            <text
              key={d.hari}
              x={x(i)}
              y={H - 8}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px] tabular"
            >
              {d.hari.slice(8, 10)}/{d.hari.slice(5, 7)}
            </text>
          ) : null,
        )}
        <path d={garis} fill="none" stroke="var(--primary)" strokeWidth={2} strokeLinejoin="round" />
        {data.map((d, i) => (
          <circle
            key={d.hari}
            cx={x(i)}
            cy={y(d.jumlah)}
            r={3}
            fill="var(--surface)"
            stroke="var(--primary)"
            strokeWidth={2}
          >
            <title>{`${formatTanggalIso(d.hari, "pendek")}: ${d.jumlah} pemeriksaan`}</title>
          </circle>
        ))}
      </svg>
      <table className="sr-only">
        <caption>Pemeriksaan per hari</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.hari}>
              <th scope="row">{formatTanggalIso(d.hari, "pendek")}</th>
              <td>{d.jumlah}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
