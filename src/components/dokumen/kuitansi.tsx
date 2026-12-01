import { formatRupiah } from "@/lib/format";
import { nomorKuitansi, terbilang, UKURAN_KERTAS, type UkuranKertas } from "@/lib/kuitansi";
import { formatTanggalIso } from "@/lib/time";
import type { DataDokumenKuitansi } from "@/server/dokumen";
import { dokterDari, identitasDari } from "./bagian-medis";
import { Bagian, KerangkaDokumen, KeteranganStatus, Rincian, waktuLengkap, zonaDari } from "./kerangka";

function siapkan(data: DataDokumenKuitansi) {
  const { d, kop, pembayaran: b } = data;
  const { id } = identitasDari(d);
  const dokter = dokterDari(d, kop);
  const tindakan = d.isi.tindakan.map((t) => ({ nama: t.nama, jumlah: t.jumlah }));
  return {
    nomor: nomorKuitansi(b.tanggalBayar, id.nomorRm, d.pemeriksaan.nomorKunjungan, b.revisi),
    pasien: id.nama,
    nomorRm: id.nomorRm,
    dokter: dokter.nama,
    sip: dokter.sip,
    tindakan,
    jumlahTindakan: tindakan.reduce((n, t) => n + t.jumlah, 0),
    batal: d.pemeriksaan.status === "BATAL",
    draf: d.pemeriksaan.status === "DRAF",
    dikoreksi: d.riwayatPembayaran.length > 0,
  };
}

export function DokumenKuitansi({
  data,
  ukuran,
  dicetak,
}: {
  data: DataDokumenKuitansi;
  ukuran: UkuranKertas;
  dicetak: Date;
}) {
  return UKURAN_KERTAS[ukuran].thermal ? (
    <StrukThermal data={data} ukuran={ukuran as "58" | "80"} dicetak={dicetak} />
  ) : (
    <KuitansiLembar data={data} kertas={ukuran as "a4" | "a5"} dicetak={dicetak} />
  );
}

function KuitansiLembar({ data, kertas, dicetak }: { data: DataDokumenKuitansi; kertas: "a4" | "a5"; dicetak: Date }) {
  const { d, kop, pembayaran: b, sudahDicetak } = data;
  const zona = zonaDari(kop);
  const k = siapkan(data);
  return (
    <KerangkaDokumen
      kertas={kertas}
      kop={kop}
      judul="Kuitansi pembayaran"
      nomor={k.nomor}
      status={k.batal ? "BATAL" : "FINAL"}
      keteranganStatus={
        k.batal ? (
          <KeteranganStatus nada="batal" judul="Kunjungan dibatalkan">
            Pembayaran tetap tercatat untuk kunjungan ini.
          </KeteranganStatus>
        ) : sudahDicetak > 0 ? (
          <KeteranganStatus nada="riwayat" judul="Cetak ulang">
            Kuitansi ini pernah dicetak {sudahDicetak} kali sebelumnya.
          </KeteranganStatus>
        ) : null
      }
      dicetak={dicetak}
    >
      <Bagian utuh>
        <Rincian
          baris={[
            ["Diterima dari", k.pasien],
            ["Nomor RM", k.nomorRm, { mono: true }],
            ["Tanggal bayar", formatTanggalIso(b.tanggalBayar)],
            [
              "Kunjungan",
              `Ke-${d.pemeriksaan.nomorKunjungan}, ${formatTanggalIso(d.pemeriksaan.waktuKunjungan.slice(0, 10))}`,
            ],
            ["Dokter", k.dokter],
            ["Status pembayaran", `Diterima${k.dikoreksi ? " (dikoreksi)" : ""}`],
          ]}
        />
      </Bagian>
      <Bagian judul={`Rincian tindakan (${k.jumlahTindakan})`}>
        {k.tindakan.length === 0 ? (
          <p className="dk-teks dk-kosong">Belum ada tindakan yang dicatat</p>
        ) : (
          <table className="dk-tabel">
            <thead>
              <tr>
                <th style={{ width: "8mm" }}>No</th>
                <th>Tindakan</th>
                <th style={{ width: "16mm" }} className="dk-angka">
                  Jumlah
                </th>
              </tr>
            </thead>
            <tbody>
              {k.tindakan.map((t, i) => (
                <tr key={i}>
                  <td className="dk-angka">{i + 1}</td>
                  <td>{t.nama}</td>
                  <td className="dk-angka">{t.jumlah}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Bagian>
      <Bagian utuh>
        <div className="dk-nominal">
          <span>Total dibayar</span>
          <strong>{formatRupiah(b.nominal)}</strong>
        </div>
        <p className="dk-terbilang">Terbilang: {terbilang(b.nominal)}</p>
        {b.catatan && <Rincian kolom={1} baris={[["Catatan", b.catatan]]} />}
      </Bagian>
      <div className="dk-ttd-blok">
        <div className="dk-ttd-baris">
          <div />
          <div className="dk-ttd">
            <span className="dk-meta">Penerima</span>
            <div className="dk-ttd-ruang">
              <em>Tanda tangan dan stempel bila diperlukan</em>
            </div>
            <span>{kop.namaPraktik}</span>
          </div>
        </div>
      </div>
      <section className="dk-pengesahan">
        <p>
          Kuitansi mencatat satu nominal pembayaran untuk kunjungan; tarif per tindakan tidak dicatat. Data diambil dari
          transaksi tercatat, terakhir diubah {waktuLengkap(b.diubahAt, zona)}.
          {k.draf ? " Rincian tindakan masih dapat berubah sampai pemeriksaan disahkan." : ""}
        </p>
      </section>
    </KerangkaDokumen>
  );
}

function StrukThermal({ data, ukuran, dicetak }: { data: DataDokumenKuitansi; ukuran: "58" | "80"; dicetak: Date }) {
  const { kop, pembayaran: b, sudahDicetak } = data;
  const zona = zonaDari(kop);
  const k = siapkan(data);
  const lebar = UKURAN_KERTAS[ukuran].lebarMm;
  return (
    <article className="dk-struk" data-kertas={ukuran} data-dokumen-status={k.batal ? "BATAL" : "FINAL"}>
      <style dangerouslySetInnerHTML={{ __html: `@page { size: ${lebar}mm 297mm; margin: 0; }` }} />
      <header className="dk-struk-kepala">
        <p className="dk-struk-praktik">{kop.namaPraktik}</p>
        <p className="dk-struk-kecil">{kop.alamatPraktik}</p>
        {kop.teleponPraktik && <p className="dk-struk-kecil">Telp. {kop.teleponPraktik}</p>}
      </header>
      <hr className="dk-struk-garis" />
      <p className="dk-struk-judul">Kuitansi pembayaran</p>
      {sudahDicetak > 0 && <p className="dk-struk-judul dk-struk-kecil">Cetak ulang</p>}
      {k.batal && <p className="dk-struk-judul dk-struk-kecil">Kunjungan dibatalkan</p>}
      <hr className="dk-struk-garis" />
      <div className="dk-struk-baris">
        <span>No</span>
        <span className="dk-struk-mono">{k.nomor}</span>
      </div>
      <div className="dk-struk-baris">
        <span>Tanggal</span>
        <span>{formatTanggalIso(b.tanggalBayar, "pendek")}</span>
      </div>
      <div className="dk-struk-baris">
        <span>Pasien</span>
        <span>{k.pasien}</span>
      </div>
      <div className="dk-struk-baris">
        <span>No. RM</span>
        <span className="dk-struk-mono">{k.nomorRm}</span>
      </div>
      <div className="dk-struk-baris">
        <span>Dokter</span>
        <span>{k.dokter}</span>
      </div>
      <hr className="dk-struk-garis" />
      {k.tindakan.length === 0 ? (
        <p className="dk-struk-kecil">Belum ada tindakan yang dicatat</p>
      ) : (
        <ul className="dk-struk-tindakan">
          {k.tindakan.map((t, i) => (
            <li key={i}>
              <span>{t.nama}</span>
              <span>×{t.jumlah}</span>
            </li>
          ))}
        </ul>
      )}
      <hr className="dk-struk-garis" />
      <div className="dk-struk-total">
        <span>Total dibayar</span>
        <strong>{formatRupiah(b.nominal)}</strong>
      </div>
      <p className="dk-struk-kecil">{terbilang(b.nominal)}</p>
      <div className="dk-struk-baris">
        <span>Status</span>
        <span>Diterima{k.dikoreksi ? " (dikoreksi)" : ""}</span>
      </div>
      {b.catatan && <p className="dk-struk-kecil">Catatan: {b.catatan}</p>}
      {k.draf && <p className="dk-struk-kecil">Rincian tindakan dapat berubah sampai pemeriksaan disahkan.</p>}
      <hr className="dk-struk-garis" />
      <p className="dk-struk-kaki">Dicetak {waktuLengkap(dicetak, zona)}</p>
      <p className="dk-struk-kaki">Terima kasih · BrinaDental ERM</p>
    </article>
  );
}
