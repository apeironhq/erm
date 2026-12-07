import { formatAngka, formatRupiah } from "@/lib/format";
import { terbilang, UKURAN_KERTAS, type UkuranKertas } from "@/lib/kuitansi";
import { LABEL_JENIS_ITEM, LABEL_METODE, LABEL_STATUS_BAYAR } from "@/lib/tagihan";
import { formatTanggalIso } from "@/lib/time";
import type { DataDokumenKuitansi } from "@/server/dokumen";
import { dokterDari, identitasDari } from "./bagian-medis";
import { Bagian, KerangkaDokumen, KeteranganStatus, Rincian, waktuLengkap, zonaDari } from "./kerangka";

// Struk dan kuitansi hanya memuat data transaksi: identitas pasien seperlunya, rincian biaya, dan pembayaran.
// Diagnosis, temuan, nomor gigi, dan catatan klinis sengaja tidak ditampilkan.

function siapkan(data: DataDokumenKuitansi) {
  const { d, kop, pembayaran: b } = data;
  const { id } = identitasDari(d);
  const dokter = dokterDari(d, kop);
  const metode = b.metode
    ? b.metode === "LAINNYA" && b.metodeKeterangan
      ? b.metodeKeterangan
      : LABEL_METODE[b.metode]
    : null;
  return {
    nomor: b.nomorTransaksi,
    pasien: id.nama,
    nomorRm: id.nomorRm,
    dokter: dokter.nama,
    metode,
    status: LABEL_STATUS_BAYAR[b.status],
    // Pembayaran lama tanpa rincian: tampilkan nama tindakan dari pemeriksaan, tanpa tarif.
    tindakanLama: d.isi.tindakan.map((t) => ({ nama: t.nama, jumlah: t.jumlah })),
    batal: d.pemeriksaan.status === "BATAL",
    dikoreksi: d.riwayatPembayaran.length > 0,
  };
}

const namaItem = (i: { jenis: keyof typeof LABEL_JENIS_ITEM; nama: string }) =>
  i.jenis === "TINDAKAN" ? i.nama : `${i.nama} (${LABEL_JENIS_ITEM[i.jenis].toLowerCase()})`;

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
  const t = b.tagihan;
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
          kolom={kertas === "a5" ? 3 : 2}
          baris={[
            ["Diterima dari", k.pasien],
            ["Nomor RM", k.nomorRm, { mono: true }],
            ["Tanggal bayar", formatTanggalIso(b.tanggalBayar)],
            [
              "Kunjungan",
              `Ke-${d.pemeriksaan.nomorKunjungan}, ${formatTanggalIso(d.pemeriksaan.waktuKunjungan.slice(0, 10))}`,
            ],
            ["Dokter", k.dokter],
            ["Metode", k.metode ?? "Tidak dicatat"],
            ["Status", `${k.status}${k.dikoreksi ? " (dikoreksi)" : ""}`],
          ]}
        />
      </Bagian>

      {t ? (
        <>
          <Bagian judul="Rincian biaya">
            {t.item.length === 0 ? (
              <p className="dk-teks dk-kosong">Tidak ada rincian biaya</p>
            ) : (
              <table className="dk-tabel" data-rincian-kuitansi>
                <thead>
                  <tr>
                    <th style={{ width: "7mm" }}>No</th>
                    <th>Rincian</th>
                    <th style={{ width: "12mm" }} className="dk-angka">
                      Jml
                    </th>
                    <th style={{ width: "26mm" }} className="dk-angka">
                      Tarif
                    </th>
                    <th style={{ width: "28mm" }} className="dk-angka">
                      Subtotal
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {t.item.map((i, n) => (
                    <tr key={n}>
                      <td className="dk-angka">{n + 1}</td>
                      <td>{namaItem(i)}</td>
                      <td className="dk-angka">{i.jumlah}</td>
                      <td className="dk-angka">{formatAngka(i.tarif)}</td>
                      <td className="dk-angka">{formatAngka(i.subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Bagian>
          <section className="dk-penutup">
            <div className="dk-penutup-kiri">
              <p className="dk-terbilang">Terbilang pembayaran: {terbilang(b.nominal)}</p>
              {b.catatan && <p className="dk-teks">Catatan: {b.catatan}</p>}
              <div className="dk-ttd">
                <span className="dk-meta">Penerima</span>
                <div className="dk-ttd-ruang">
                  <em>Tanda tangan dan stempel bila diperlukan</em>
                </div>
                <span>{kop.namaPraktik}</span>
              </div>
            </div>
            <dl className="dk-hitung" data-hitung-kuitansi>
              <div>
                <dt>Subtotal</dt>
                <dd>{formatRupiah(t.subtotal)}</dd>
              </div>
              {t.potongan && (
                <div>
                  <dt>
                    Pengurangan{t.potongan.jenis === "PERSEN" ? ` ${t.potongan.nilai}%` : ""}
                    <span className="dk-hitung-ket">{t.potongan.alasan}</span>
                  </dt>
                  <dd>−{formatRupiah(t.potongan.rupiah)}</dd>
                </div>
              )}
              <div className="dk-hitung-total">
                <dt>Total tagihan</dt>
                <dd>{formatRupiah(t.total)}</dd>
              </div>
              <div>
                <dt>{b.metode === "TUNAI" ? "Uang diterima" : "Dibayar"}</dt>
                <dd>{formatRupiah(t.uangDiterima)}</dd>
              </div>
              {t.kembalian > 0 && (
                <div>
                  <dt>Kembalian</dt>
                  <dd>{formatRupiah(t.kembalian)}</dd>
                </div>
              )}
              {t.sisa > 0 && (
                <div className="dk-hitung-sisa">
                  <dt>Sisa pembayaran</dt>
                  <dd>{formatRupiah(t.sisa)}</dd>
                </div>
              )}
            </dl>
          </section>
        </>
      ) : (
        <>
          <Bagian judul="Tindakan kunjungan">
            {k.tindakanLama.length === 0 ? (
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
                  {k.tindakanLama.map((x, i) => (
                    <tr key={i}>
                      <td className="dk-angka">{i + 1}</td>
                      <td>{x.nama}</td>
                      <td className="dk-angka">{x.jumlah}</td>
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
        </>
      )}
      <section className="dk-pengesahan">
        <p>
          {t
            ? "Tarif dicatat saat transaksi sehingga perubahan Data Master tidak mengubah kuitansi ini."
            : "Pembayaran ini dicatat sebagai satu nominal sebelum rincian tagihan tersedia."}{" "}
          Terakhir diubah {waktuLengkap(b.diubahAt, zona)}.
        </p>
      </section>
    </KerangkaDokumen>
  );
}

function BarisStruk({ label, nilai, mono }: { label: string; nilai: React.ReactNode; mono?: boolean }) {
  return (
    <div className="dk-struk-baris">
      <span>{label}</span>
      <span className={mono ? "dk-struk-mono" : undefined}>{nilai}</span>
    </div>
  );
}

function StrukThermal({ data, ukuran, dicetak }: { data: DataDokumenKuitansi; ukuran: "58" | "80"; dicetak: Date }) {
  const { kop, pembayaran: b, sudahDicetak } = data;
  const zona = zonaDari(kop);
  const k = siapkan(data);
  const t = b.tagihan;
  const lebar = UKURAN_KERTAS[ukuran].lebarCetakMm;
  return (
    <article className="dk-struk" data-kertas={ukuran} data-dokumen-status={k.batal ? "BATAL" : "FINAL"}>
      <style dangerouslySetInnerHTML={{ __html: `@page { size: ${lebar}mm 297mm; margin: 0; }` }} />
      <header className="dk-struk-kepala">
        <p className="dk-struk-praktik">{kop.namaPraktik}</p>
        <p className="dk-struk-kecil">{kop.alamatPraktik}</p>
        {kop.teleponPraktik && <p className="dk-struk-kecil">Telp. {kop.teleponPraktik}</p>}
      </header>
      <hr className="dk-struk-garis" />
      <p className="dk-struk-judul">Struk pembayaran</p>
      {sudahDicetak > 0 && <p className="dk-struk-judul dk-struk-kecil">Cetak ulang</p>}
      {k.batal && <p className="dk-struk-judul dk-struk-kecil">Kunjungan dibatalkan</p>}
      <hr className="dk-struk-garis" />
      <BarisStruk label="No" nilai={k.nomor} mono />
      <BarisStruk label="Tanggal" nilai={formatTanggalIso(b.tanggalBayar, "pendek")} />
      <BarisStruk label="Pasien" nilai={k.pasien} />
      <BarisStruk label="No. RM" nilai={k.nomorRm} mono />
      <BarisStruk label="Dokter" nilai={k.dokter} />
      <hr className="dk-struk-garis" />
      {t ? (
        <>
          {t.item.length === 0 ? (
            <p className="dk-struk-kecil">Tidak ada rincian biaya</p>
          ) : (
            <ul className="dk-struk-item" data-rincian-struk>
              {t.item.map((i, n) => (
                <li key={n}>
                  <span className="dk-struk-item-nama">{namaItem(i)}</span>
                  <span className="dk-struk-item-hitung">
                    <span>
                      {i.jumlah} × {formatAngka(i.tarif)}
                    </span>
                    <span>{formatAngka(i.subtotal)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <hr className="dk-struk-garis" />
          <BarisStruk label="Subtotal" nilai={formatAngka(t.subtotal)} />
          {t.potongan && (
            <>
              <BarisStruk
                label={`Pengurangan${t.potongan.jenis === "PERSEN" ? ` ${t.potongan.nilai}%` : ""}`}
                nilai={`−${formatAngka(t.potongan.rupiah)}`}
              />
              <p className="dk-struk-kecil">{t.potongan.alasan}</p>
            </>
          )}
          <div className="dk-struk-total">
            <span>Total</span>
            <strong>{formatRupiah(t.total)}</strong>
          </div>
          <hr className="dk-struk-garis" />
          <BarisStruk label={k.metode ?? "Dibayar"} nilai={formatAngka(t.uangDiterima)} />
          {t.kembalian > 0 && <BarisStruk label="Kembalian" nilai={formatAngka(t.kembalian)} />}
          {t.sisa > 0 && <BarisStruk label="Sisa" nilai={formatAngka(t.sisa)} />}
          <BarisStruk label="Status" nilai={`${k.status}${k.dikoreksi ? " (dikoreksi)" : ""}`} />
        </>
      ) : (
        <>
          {k.tindakanLama.length === 0 ? (
            <p className="dk-struk-kecil">Belum ada tindakan yang dicatat</p>
          ) : (
            <ul className="dk-struk-tindakan">
              {k.tindakanLama.map((x, i) => (
                <li key={i}>
                  <span>{x.nama}</span>
                  <span>×{x.jumlah}</span>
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
        </>
      )}
      {b.catatan && <p className="dk-struk-kecil">Catatan: {b.catatan}</p>}
      <hr className="dk-struk-garis" />
      <p className="dk-struk-kaki">Dicetak {waktuLengkap(dicetak, zona)}</p>
      <p className="dk-struk-kaki">Terima kasih</p>
    </article>
  );
}
