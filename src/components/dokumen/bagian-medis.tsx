import { DiagramOdontogram, type KondisiVisual } from "@/components/odontogram/diagram";
import { LegendaOdontogram } from "@/components/odontogram/legenda";
import { LABEL_KEPUTUSAN, LABEL_METODE, LABEL_PEMBERI, susunRantai } from "@/lib/consent";
import { formatRupiah } from "@/lib/format";
import { LABEL_DENTISI, labelPermukaan } from "@/lib/odontogram";
import { LABEL_METODE as LABEL_METODE_BAYAR, LABEL_STATUS_BAYAR } from "@/lib/tagihan";
import { JENIS_KELAMIN, LABEL_STATUS_INFO, type StatusInfo } from "@/lib/schemas/pasien";
import { formatTanggalIso, formatUmur, hitungUmur, type ZonaPraktik } from "@/lib/time";
import type { KopDokumen, StatusDokumen } from "@/server/dokumen";
import type { KondisiGigi } from "@/server/pemeriksaan/odontogram";
import type { DetailRiwayat } from "@/server/riwayat";
import { Bagian, KeteranganStatus, Rincian, Teks, waktuLengkap, type BarisRincian } from "./kerangka";

export function identitasDari(d: DetailRiwayat) {
  const s = d.snapshotIdentitas;
  return { id: s ?? { ...d.pasienTerkini, umurSaatKunjungan: null }, dariSnapshot: !!s };
}

export function nomorDokumen(d: DetailRiwayat) {
  const id = identitasDari(d).id;
  return `${id.nomorRm} / K${d.pemeriksaan.nomorKunjungan} / V${d.versi.nomor}`;
}

export function dokterDari(d: DetailRiwayat, kop: KopDokumen) {
  return d.snapshotDokter ?? { nama: kop.namaDokter, str: kop.str, sip: kop.sip, namaPraktik: kop.namaPraktik };
}

export function KeteranganPemeriksaan({
  d,
  status,
  zona,
}: {
  d: DetailRiwayat;
  status: StatusDokumen;
  zona: ZonaPraktik;
}) {
  if (status === "DRAF")
    return (
      <KeteranganStatus nada="draf" judul="Draf — belum disahkan">
        Isi masih dapat berubah. Dokumen ini bukan rekam medis resmi.
      </KeteranganStatus>
    );
  if (status === "BATAL")
    return (
      <KeteranganStatus nada="batal" judul="Pemeriksaan dibatalkan">
        {d.pemeriksaan.batalAt ? `Dibatalkan ${waktuLengkap(d.pemeriksaan.batalAt, zona)}. ` : ""}
        Alasan: {d.pemeriksaan.batalAlasan ?? "tidak dicatat"}
      </KeteranganStatus>
    );
  if (status === "DIGANTIKAN")
    return (
      <KeteranganStatus nada="riwayat" judul={`Versi ${d.versi.nomor} — sudah digantikan`}>
        {d.versi.digantikanOleh
          ? `Digantikan oleh versi ${d.versi.digantikanOleh.nomor}${d.versi.digantikanOleh.disahkanAt ? ` yang disahkan ${waktuLengkap(d.versi.digantikanOleh.disahkanAt, zona)}` : ""}. `
          : ""}
        Gunakan versi yang berlaku untuk keperluan resmi.
      </KeteranganStatus>
    );
  return null;
}

function infoStatus(s: StatusInfo, isi: string | null) {
  return `${LABEL_STATUS_INFO[s]}${isi ? `: ${isi}` : ""}`;
}

export function IdentitasKunjungan({
  d,
  kop,
  zona,
  lengkap,
}: {
  d: DetailRiwayat;
  kop: KopDokumen;
  zona: ZonaPraktik;
  lengkap?: boolean;
}) {
  const { id, dariSnapshot } = identitasDari(d);
  const dokter = dokterDari(d, kop);
  const umur =
    ("umurSaatKunjungan" in id ? id.umurSaatKunjungan : null) ??
    hitungUmur(id.tanggalLahir, new Date(d.pemeriksaan.waktuKunjungan), zona);
  const baris: BarisRincian[] = [
    ["Nama pasien", id.nama],
    ["Nomor RM", id.nomorRm, { mono: true }],
    ["Tanggal lahir", `${[id.tempatLahir, formatTanggalIso(id.tanggalLahir)].filter(Boolean).join(", ")}`],
    ["Umur saat kunjungan", umur ? formatUmur(umur) : null],
    ["Jenis kelamin", id.jenisKelamin ? JENIS_KELAMIN[id.jenisKelamin as keyof typeof JENIS_KELAMIN] : null],
    ["Jenis pasien", id.jenisPasien],
  ];
  if (lengkap)
    baris.push(
      ["NIK", id.nik, { mono: true }],
      ["Kontak", id.kontak],
      ["Alamat", id.alamat],
      ["Status pernikahan", id.statusPernikahan],
    );
  baris.push(
    ["Alergi", infoStatus(id.alergiStatus as StatusInfo, id.alergi)],
    ["Riwayat penyakit", infoStatus(id.riwayatPenyakitStatus as StatusInfo, id.riwayatPenyakit)],
  );
  return (
    <>
      <Bagian judul="Kunjungan" utuh>
        <Rincian
          kolom={3}
          baris={[
            ["Tanggal kunjungan", waktuLengkap(d.pemeriksaan.waktuKunjungan, zona)],
            ["Kunjungan ke", String(d.pemeriksaan.nomorKunjungan)],
            ["Versi catatan", `${d.versi.nomor}${d.versi.jenis === "KOREKSI" ? " (koreksi)" : ""}`],
            ["Dokter pemeriksa", dokter.nama],
            ["STR", dokter.str],
            ["SIP", dokter.sip],
          ]}
        />
      </Bagian>
      <Bagian judul={dariSnapshot ? "Identitas pasien saat disahkan" : "Identitas pasien"} utuh>
        <Rincian baris={baris} />
        {!dariSnapshot && (
          <p className="dk-meta">Belum disahkan, sehingga identitas diambil dari data pasien saat ini.</p>
        )}
      </Bagian>
    </>
  );
}

export function Anamnesis({ d }: { d: DetailRiwayat }) {
  return (
    <Bagian judul="Anamnesis">
      <h3>Subjektif</h3>
      <Teks isi={d.isi.subjektif} />
      <h3>Objektif</h3>
      <Teks isi={d.isi.objektif} />
    </Bagian>
  );
}

export function Diagnosis({ d }: { d: DetailRiwayat }) {
  return (
    <Bagian judul="Diagnosis (ICD-10)" utuh={d.isi.diagnosis.length <= 6}>
      {d.isi.diagnosis.length === 0 ? (
        <Teks isi={null} kosongTeks="Belum ada diagnosis" />
      ) : (
        <table className="dk-tabel">
          <thead>
            <tr>
              <th style={{ width: "18mm" }}>Kode</th>
              <th>Diagnosis</th>
              <th style={{ width: "22mm" }}>Peran</th>
            </tr>
          </thead>
          <tbody>
            {d.isi.diagnosis.map((x) => (
              <tr key={x.icdKode}>
                <td className="dk-kode">{x.icdKode}</td>
                <td>{x.icdNama}</td>
                <td>{x.peran === "UTAMA" ? "Utama" : "Sekunder"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Bagian>
  );
}

export function Rencana({ d }: { d: DetailRiwayat }) {
  return (
    <Bagian judul="Rencana perawatan">
      <Teks isi={d.isi.rencanaPerawatan} />
    </Bagian>
  );
}

export function TindakLanjut({ d }: { d: DetailRiwayat }) {
  const t = d.isi.tindakLanjut;
  return (
    <Bagian judul="Tindak lanjut" utuh>
      {!t ? (
        <Teks isi={null} />
      ) : t.tidakAda ? (
        <p className="dk-teks">Tidak ada tindak lanjut</p>
      ) : (
        <Rincian
          kolom={1}
          baris={[
            ["Instruksi", t.instruksi],
            ["Tanggal kontrol", t.tanggalKontrol ? formatTanggalIso(t.tanggalKontrol) : "Tidak dijadwalkan"],
          ]}
        />
      )}
    </Bagian>
  );
}

export function Tindakan({ d }: { d: DetailRiwayat }) {
  return (
    <Bagian judul="Tindakan">
      {d.isi.tindakan.length === 0 ? (
        <Teks isi={null} kosongTeks="Belum ada tindakan" />
      ) : (
        <table className="dk-tabel">
          <thead>
            <tr>
              <th style={{ width: "8mm" }}>No</th>
              <th>Tindakan</th>
              <th style={{ width: "22mm" }}>ICD-9-CM</th>
              <th style={{ width: "14mm" }}>Gigi</th>
              <th style={{ width: "14mm" }} className="dk-angka">
                Jumlah
              </th>
            </tr>
          </thead>
          <tbody>
            {d.isi.tindakan.map((t, i) => (
              <tr key={i}>
                <td className="dk-angka">{i + 1}</td>
                <td>
                  {t.nama}
                  {t.memerlukanConsent ? <span className="dk-meta"> · memerlukan consent</span> : null}
                </td>
                <td className="dk-kode">{t.kodeIcd9cm ?? "—"}</td>
                <td className="dk-angka">{t.gigiFdi ?? "—"}</td>
                <td className="dk-angka">{t.jumlah}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Bagian>
  );
}

export function Odontogram({ d, kamus, ringkas }: { d: DetailRiwayat; kamus: KondisiGigi[]; ringkas?: boolean }) {
  const o = d.odontogram;
  const kondisi = new Map<number, KondisiVisual>(kamus.map((k) => [k.id, k]));
  return (
    <Bagian judul="Odontogram">
      {!o.dentisi ? (
        <Teks isi={null} kosongTeks="Odontogram tidak diisi pada kunjungan ini" />
      ) : (
        <>
          <div className="dk-gambar-odontogram">
            <p className="dk-meta">
              Dentisi {LABEL_DENTISI[o.dentisi].toLowerCase()} · penomoran FDI · kanan pasien di sisi kiri gambar
            </p>
            <div className="dk-odontogram">
              <DiagramOdontogram
                dentisi={o.dentisi}
                status={new Map(o.gigi.map((g) => [g.fdi, g.status]))}
                temuan={o.temuan.map((t) => ({
                  id: t.id,
                  fdi: t.fdi,
                  permukaan: t.permukaan,
                  kondisiId: t.kondisiId,
                  dariBaseline: t.dariBaseline,
                }))}
                kondisi={kondisi}
                terpilih={null}
                label={`Odontogram versi ${d.versi.nomor}`}
              />
            </div>
            <LegendaOdontogram kamus={kamus.filter((k) => o.temuan.some((t) => t.kondisiId === k.id))} />
          </div>
          {!ringkas &&
            (o.temuan.length === 0 ? (
              <Teks isi={null} kosongTeks="Tidak ada temuan yang dicatat" />
            ) : (
              <table className="dk-tabel">
                <thead>
                  <tr>
                    <th style={{ width: "12mm" }}>Gigi</th>
                    <th style={{ width: "32mm" }}>Permukaan</th>
                    <th>Kondisi</th>
                    <th>Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {o.temuan.map((t) => (
                    <tr key={t.id}>
                      <td className="dk-angka">{t.fdi}</td>
                      <td>{labelPermukaan(t.fdi, t.permukaan)}</td>
                      <td>
                        {t.kondisiNama}
                        {t.dariBaseline ? <span className="dk-meta"> · dari kunjungan sebelumnya</span> : null}
                      </td>
                      <td>{t.catatan ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
        </>
      )}
    </Bagian>
  );
}

export function RingkasanConsent({ d, zona }: { d: DetailRiwayat; zona: ZonaPraktik }) {
  const rantai = susunRantai(d.consent);
  return (
    <Bagian judul="Informed consent" utuh={rantai.length <= 4}>
      {rantai.length === 0 ? (
        <Teks isi={null} kosongTeks="Tidak ada informed consent pada kunjungan ini" />
      ) : (
        <table className="dk-tabel">
          <thead>
            <tr>
              <th>Tindakan</th>
              <th style={{ width: "30mm" }}>Keputusan</th>
              <th style={{ width: "44mm" }}>Waktu</th>
            </tr>
          </thead>
          <tbody>
            {rantai.map((r) => {
              const e = r.efektif;
              return (
                <tr key={r.akar.id}>
                  <td>{r.akar.isi.tindakan.join(", ") || "—"}</td>
                  <td>{e?.keputusan ? LABEL_KEPUTUSAN[e.keputusan] : "Belum diputuskan"}</td>
                  <td>{e?.diputuskanAt ? waktuLengkap(e.diputuskanAt, zona) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Bagian>
  );
}

export function Pembayaran({ d, zona }: { d: DetailRiwayat; zona: ZonaPraktik }) {
  const b = d.pembayaran;
  return (
    <Bagian judul="Pembayaran" utuh>
      {!b ? (
        <Teks isi={null} kosongTeks="Pembayaran belum diisi" />
      ) : (
        <>
          <div className="dk-nominal">
            <span>{b.tagihan ? "Total tagihan" : "Nominal dibayar"}</span>
            <strong>{formatRupiah(b.tagihan?.total ?? b.nominal)}</strong>
          </div>
          <Rincian
            baris={[
              ["Nomor transaksi", b.nomorTransaksi, { mono: true }],
              ["Status", LABEL_STATUS_BAYAR[b.status]],
              ...(b.tagihan
                ? ([
                    ["Dibayar", formatRupiah(b.nominal)],
                    ["Sisa", b.tagihan.sisa > 0 ? formatRupiah(b.tagihan.sisa) : null],
                  ] satisfies BarisRincian[])
                : []),
              ["Metode", b.metode ? LABEL_METODE_BAYAR[b.metode] : null],
              ["Tanggal bayar", formatTanggalIso(b.tanggalBayar)],
              ["Terakhir diubah", waktuLengkap(b.diubahAt, zona)],
              ["Catatan", b.catatan],
            ]}
          />
        </>
      )}
    </Bagian>
  );
}

export function RiwayatPembayaran({ d, zona }: { d: DetailRiwayat; zona: ZonaPraktik }) {
  if (d.riwayatPembayaran.length === 0) return null;
  const rp = (n: number | null) => (n === null ? "—" : formatRupiah(n));
  return (
    <Bagian judul="Riwayat perubahan pembayaran">
      <table className="dk-tabel">
        <thead>
          <tr>
            <th style={{ width: "40mm" }}>Waktu</th>
            <th>Perubahan</th>
            <th>Alasan</th>
          </tr>
        </thead>
        <tbody>
          {d.riwayatPembayaran.map((r) => (
            <tr key={r.id}>
              <td>{waktuLengkap(r.dibuatAt, zona)}</td>
              <td>
                {rp(r.nominalSebelum)} → {rp(r.nominalSesudah)}
              </td>
              <td>{r.alasan}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Bagian>
  );
}

export function Pengesahan({
  d,
  kop,
  status,
  zona,
}: {
  d: DetailRiwayat;
  kop: KopDokumen;
  status: StatusDokumen;
  zona: ZonaPraktik;
}) {
  const dokter = dokterDari(d, kop);
  return (
    <section className="dk-pengesahan">
      {status === "DRAF" ? (
        <p>Belum disahkan. Dokumen ini dicetak dari draf dan bukan rekam medis resmi.</p>
      ) : d.versi.disahkanAt ? (
        <p>
          Disahkan secara elektronik di BrinaDental ERM oleh {dokter.nama} pada {waktuLengkap(d.versi.disahkanAt, zona)}
          , versi {d.versi.nomor}
          {d.versi.koreksiAlasan ? ` (koreksi: ${d.versi.koreksiAlasan})` : ""}.
        </p>
      ) : (
        <p>Kunjungan ini tidak pernah disahkan.</p>
      )}
    </section>
  );
}

export function KeteranganMetode({
  metode,
  keterangan,
}: {
  metode: keyof typeof LABEL_METODE | null;
  keterangan: string | null;
}) {
  return (
    <>
      {metode ? LABEL_METODE[metode] : "Metode bukti belum dipilih"}
      {keterangan ? ` — ${keterangan}` : ""}
    </>
  );
}

export function labelPemberi(h: keyof typeof LABEL_PEMBERI | null) {
  return h ? LABEL_PEMBERI[h] : null;
}
