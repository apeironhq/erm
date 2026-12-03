import { formatAngka, formatRupiah } from "@/lib/format";
import { formatTanggal, formatTanggalIso, isTanggalValid } from "@/lib/time";
import type { KopDokumen } from "@/server/dokumen";
import type { DataLaporan, KolomLaporan } from "@/server/ekspor/laporan";
import { Bagian, KerangkaDokumen, KeteranganStatus, zonaDari } from "./kerangka";

type Nilai = DataLaporan["baris"][number][string];

function isiSel(k: KolomLaporan, v: Nilai): [React.ReactNode, string | undefined] {
  if (v === null || v === undefined || v === "") return ["—", "dk-kosong"];
  if (typeof v === "boolean") return [v ? "Ya" : "Tidak", undefined];
  if (typeof v === "object") return [v.mentah, undefined];
  switch (k.jenis) {
    case "uang":
      return [typeof v === "number" ? formatRupiah(v) : v, "dk-angka"];
    case "angka":
      return [typeof v === "number" ? formatAngka(v) : v, "dk-angka"];
    case "tanggal":
      return [typeof v === "string" && isTanggalValid(v) ? formatTanggalIso(v, "pendek") : v, "dk-tanggal"];
    case "kode":
      return [v, "dk-kode"];
    default:
      return [v, undefined];
  }
}

function Sel({ k, v }: { k: KolomLaporan; v: Nilai }) {
  const [isi, kelas] = isiSel(k, v);
  return (
    <td className={kelas} data-kolom={k.kode}>
      {isi}
    </td>
  );
}

const kanan = (k: KolomLaporan) => k.jenis === "uang" || k.jenis === "angka";

function Daftar({
  judul,
  kosong,
  kepala,
  baris,
}: {
  judul: string;
  kosong: string;
  kepala: [string, string];
  baris: { label: React.ReactNode; nilai: string }[];
}) {
  return (
    <div className="dk-rekap-daftar">
      <h3>{judul}</h3>
      {baris.length === 0 ? (
        <p className="dk-kosong">{kosong}</p>
      ) : (
        <table className="dk-tabel">
          <thead>
            <tr>
              <th>{kepala[0]}</th>
              <th className="dk-angka">{kepala[1]}</th>
            </tr>
          </thead>
          <tbody>
            {baris.map((b, i) => (
              <tr key={i}>
                <td>{b.label}</td>
                <td className="dk-angka">{b.nilai}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Laporan periode A4 lanskap: ringkasan praktik, tabel rinci, dan pengesahan dokter (EXPORT_AUDIT.md E4). */
export function DokumenLaporan({ data, kop, dicetak }: { data: DataLaporan; kop: KopDokumen; dicetak: Date }) {
  const zona = zonaDari(kop);
  const r = data.ringkasan;
  const kolomUang = data.kolom.filter((k) => k.jenis === "uang");
  const jumlahUang = (kode: string) =>
    data.baris.reduce((s, b) => s + (typeof b[kode] === "number" ? (b[kode] as number) : 0), 0);
  const nomorIzin = kop.sip ? `SIP ${kop.sip}` : kop.str ? `STR ${kop.str}` : null;

  return (
    <KerangkaDokumen
      kertas="a4-lanskap"
      kop={kop}
      judul={data.judul}
      nomor={data.periode}
      nomorMono={false}
      status="FINAL"
      dicetak={dicetak}
    >
      <div className="dk-laporan-filter" data-laporan="">
        <div>{data.filter}</div>
        <div className="dk-meta">
          Rekap praktik, bukan laporan akuntansi. Hanya kunjungan final dan batal dari versi berlaku; draf tidak
          termasuk.
        </div>
      </div>

      <Bagian judul="Ringkasan" utuh>
        <dl className="dk-statistik">
          <div>
            <dt>Kunjungan final</dt>
            <dd>{formatAngka(r.kunjungan)}</dd>
            <p>{r.batal ? `${formatAngka(r.batal)} kunjungan batal tidak dihitung` : "Tidak ada kunjungan batal"}</p>
          </div>
          <div>
            <dt>Pasien</dt>
            <dd>{formatAngka(r.pasien)}</dd>
            <p>Pasien dengan kunjungan final</p>
          </div>
          <div>
            <dt>Tindakan</dt>
            <dd>{formatAngka(r.tindakan)}</dd>
            <p>Jumlah tindakan dari versi berlaku</p>
          </div>
          <div>
            <dt>Total dibayar</dt>
            <dd>{formatRupiah(r.dibayar)}</dd>
            <p>{formatAngka(r.metode.reduce((s, m) => s + m.jumlah, 0))} pembayaran dari kunjungan final</p>
          </div>
        </dl>
        <div className="dk-rekap">
          <Daftar
            judul="Tindakan terbanyak"
            kosong="Belum ada tindakan"
            kepala={["Tindakan", "Jumlah"]}
            baris={r.tindakanTop.map((t) => ({ label: t.nama, nilai: formatAngka(t.jumlah) }))}
          />
          <Daftar
            judul="Diagnosis terbanyak"
            kosong="Belum ada diagnosis"
            kepala={["Diagnosis", "Kunjungan"]}
            baris={r.diagnosisTop.map((d) => ({
              label: (
                <>
                  <span className="dk-kode">{d.kode}</span> {d.nama}
                </>
              ),
              nilai: formatAngka(d.jumlah),
            }))}
          />
          <Daftar
            judul="Pembayaran per metode"
            kosong="Belum ada pembayaran"
            kepala={["Metode", "Total"]}
            baris={r.metode.map((m) => ({
              label: `${m.label} (${formatAngka(m.jumlah)})`,
              nilai: formatRupiah(m.total),
            }))}
          />
        </div>
      </Bagian>

      <Bagian judul={`Rincian ${data.satuan}`}>
        {data.baris.length === 0 ? (
          <p className="dk-kosong">Tidak ada {data.satuan} pada periode dan filter ini.</p>
        ) : (
          <table className="dk-tabel dk-tabel-laporan" data-baris-laporan={data.baris.length}>
            <thead>
              <tr>
                <th className="dk-angka">No</th>
                {data.kolom.map((k) => (
                  <th key={k.kode} className={kanan(k) ? "dk-angka" : undefined} data-kolom={k.kode}>
                    {k.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.baris.map((b, i) => (
                <tr key={i} data-batal={b.status === "Batal" ? "" : undefined}>
                  <td className="dk-angka dk-kosong">{i + 1}</td>
                  {data.kolom.map((k) => (
                    <Sel key={k.kode} k={k} v={b[k.kode]} />
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={1 + data.kolom.findIndex((k) => k.jenis === "uang") || data.kolom.length + 1}>
                  Jumlah: {formatAngka(data.baris.length)} {data.satuan}
                </td>
                {kolomUang.length > 0 &&
                  data.kolom.slice(data.kolom.findIndex((k) => k.jenis === "uang")).map((k) => (
                    <td key={k.kode} className="dk-angka">
                      {k.jenis === "uang" ? formatRupiah(jumlahUang(k.kode)) : null}
                    </td>
                  ))}
              </tr>
            </tfoot>
          </table>
        )}
        {data.p.data === "kunjungan" && r.batal > 0 && (
          <KeteranganStatus nada="riwayat" judul="Kunjungan batal">
            Ditampilkan dengan label Batal. Isi klinis dan tagihannya dikosongkan dan tidak masuk jumlah.
          </KeteranganStatus>
        )}
      </Bagian>

      <div className="dk-ttd-laporan">
        <p>{formatTanggal(dicetak, zona)}</p>
        <p>Dokter penanggung jawab</p>
        <div className="dk-ttd-laporan-ruang" />
        <p className="dk-ttd-laporan-nama">{kop.namaDokter}</p>
        {nomorIzin && <p className="dk-meta">{nomorIzin}</p>}
      </div>
    </KerangkaDokumen>
  );
}
