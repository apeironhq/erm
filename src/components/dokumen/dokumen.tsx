import { LABEL_JALUR, LABEL_KEPUTUSAN } from "@/lib/consent";
import { JENIS_DOKUMEN, type JenisDokumen } from "@/lib/dokumen";
import { JENIS_KELAMIN, LABEL_STATUS_INFO, type StatusInfo } from "@/lib/schemas/pasien";
import { formatTanggal, formatTanggalIso, formatUmur, hitungUmur } from "@/lib/time";
import type { DataDokumenConsent, DataDokumenPasien, DataDokumenPemeriksaan } from "@/server/dokumen";
import {
  Anamnesis,
  Diagnosis,
  identitasDari,
  IdentitasKunjungan,
  KeteranganMetode,
  KeteranganPemeriksaan,
  labelPemberi,
  nomorDokumen,
  Odontogram,
  Pembayaran,
  Pengesahan,
  Rencana,
  RiwayatPembayaran,
  RingkasanConsent,
  TindakLanjut,
  Tindakan,
} from "./bagian-medis";
import {
  Bagian,
  KerangkaDokumen,
  KeteranganStatus,
  Rincian,
  Teks,
  waktuLengkap,
  zonaDari,
  type BarisRincian,
} from "./kerangka";

export function DokumenPemeriksaan({
  jenis,
  data,
  dicetak,
}: {
  jenis: JenisDokumen;
  data: DataDokumenPemeriksaan;
  dicetak: Date;
}) {
  const { d, kop, kamus, status } = data;
  const zona = zonaDari(kop);
  const umum = { d, kop, zona };
  const isi = (() => {
    switch (jenis) {
      case "rekam-medis":
        return (
          <>
            <IdentitasKunjungan {...umum} lengkap />
            <Anamnesis d={d} />
            <Diagnosis d={d} />
            <Rencana d={d} />
            <Odontogram d={d} kamus={kamus} />
            <RingkasanConsent d={d} zona={zona} />
            <TindakLanjut d={d} />
            <Tindakan d={d} />
            <Pembayaran d={d} zona={zona} />
          </>
        );
      case "resume":
        return (
          <>
            <IdentitasKunjungan {...umum} />
            <Bagian judul="Keluhan dan pemeriksaan">
              <Teks isi={d.isi.subjektif} />
              <Teks isi={d.isi.objektif} />
            </Bagian>
            <Diagnosis d={d} />
            <Tindakan d={d} />
            <Rencana d={d} />
            <TindakLanjut d={d} />
          </>
        );
      case "odontogram":
        return (
          <>
            <IdentitasKunjungan {...umum} />
            <Odontogram d={d} kamus={kamus} />
          </>
        );
      case "rencana":
        return (
          <>
            <IdentitasKunjungan {...umum} />
            <Diagnosis d={d} />
            <Rencana d={d} />
          </>
        );
      case "tindak-lanjut":
        return (
          <>
            <IdentitasKunjungan {...umum} />
            <TindakLanjut d={d} />
          </>
        );
      case "tindakan":
        return (
          <>
            <IdentitasKunjungan {...umum} />
            <Tindakan d={d} />
          </>
        );
      case "pembayaran":
        return (
          <>
            <IdentitasKunjungan {...umum} />
            <Pembayaran d={d} zona={zona} />
            <Tindakan d={d} />
            <RiwayatPembayaran d={d} zona={zona} />
            <p className="dk-meta">
              Bukti ini mencatat nominal yang dibayarkan untuk kunjungan. Aplikasi tidak menghitung tarif atau tagihan.
            </p>
          </>
        );
      default:
        return null;
    }
  })();
  return (
    <KerangkaDokumen
      kop={kop}
      judul={JENIS_DOKUMEN[jenis].judul}
      nomor={nomorDokumen(d)}
      status={status}
      keteranganStatus={<KeteranganPemeriksaan d={d} status={status} zona={zona} />}
      dicetak={dicetak}
    >
      {isi}
      <Pengesahan d={d} kop={kop} status={status} zona={zona} />
    </KerangkaDokumen>
  );
}

export function DokumenConsent({
  data,
  consentId,
  dicetak,
}: {
  data: DataDokumenConsent;
  consentId: string;
  dicetak: Date;
}) {
  const { d, kop, rantai, ttd } = data;
  const zona = zonaDari(kop);
  const efektif = rantai.efektif;
  const status = efektif ? "FINAL" : "DRAF";
  const { id } = identitasDari(d);
  return (
    <KerangkaDokumen
      kop={kop}
      judul="Informed consent"
      nomor={`${id.nomorRm} / K${d.pemeriksaan.nomorKunjungan} / IC-${consentId.slice(-6).toUpperCase()}`}
      status={status}
      keteranganStatus={
        !efektif ? (
          <KeteranganStatus nada="draf" judul="Belum diputuskan">
            Keputusan pasien belum dicatat. Dokumen ini bukan bukti persetujuan.
          </KeteranganStatus>
        ) : d.pemeriksaan.status === "BATAL" ? (
          <KeteranganStatus nada="batal" judul="Pemeriksaan terkait dibatalkan">
            Alasan: {d.pemeriksaan.batalAlasan ?? "tidak dicatat"}
          </KeteranganStatus>
        ) : null
      }
      dicetak={dicetak}
    >
      <IdentitasKunjungan d={d} kop={kop} zona={zona} />
      {rantai.urutan.map((c, i) => {
        const penarikan = !!c.consentSebelumnyaId;
        return (
          <Bagian key={c.id} judul={penarikan ? `Perubahan keputusan ${i}` : "Penjelasan dan keputusan"}>
            {!penarikan && (
              <>
                <Rincian
                  kolom={1}
                  baris={[
                    ["Tindakan yang dijelaskan", c.isi.tindakan.join(", ")],
                    ["Indikasi dan tujuan", c.isi.indikasi],
                    ["Manfaat", c.isi.manfaat],
                    ["Risiko dan komplikasi", c.isi.risiko],
                    ["Alternatif", c.isi.alternatif],
                  ]}
                />
              </>
            )}
            <Rincian
              baris={[
                ["Pemberi keputusan", labelPemberi(c.isi.pemberiHubungan)],
                ["Nama pemberi", c.isi.pemberiNama],
                ...(c.isi.waliKeterangan ? [["Keterangan wali", c.isi.waliKeterangan] as BarisRincian] : []),
                ["Dokter penjelas", c.dokterPenjelas?.nama ?? null],
                ["Keputusan", c.keputusan ? LABEL_KEPUTUSAN[c.keputusan] : "Belum diputuskan"],
                ["Waktu keputusan", c.diputuskanAt ? waktuLengkap(c.diputuskanAt, zona) : null],
                ["Dicatat melalui", c.dicatatMelalui ? LABEL_JALUR[c.dicatatMelalui] : null],
                [
                  "Metode bukti",
                  <KeteranganMetode key="m" metode={c.isi.metodeBukti} keterangan={c.isi.buktiKeterangan} />,
                ],
                ...(c.alasan ? [["Alasan", c.alasan] as BarisRincian] : []),
              ]}
            />
            <div className="dk-ttd-blok">
              <div className="dk-ttd-baris">
                <div className="dk-ttd">
                  <span className="dk-meta">Tanda tangan pemberi keputusan</span>
                  <div className="dk-ttd-ruang">
                    {ttd.get(c.id) ? (
                      <img src={ttd.get(c.id)} alt={`Tanda tangan ${c.isi.pemberiNama ?? "pemberi keputusan"}`} />
                    ) : (
                      <em>
                        {c.keputusan
                          ? "Tanda tangan tidak direkam di aplikasi. Lihat metode bukti."
                          : "Belum ada keputusan"}
                      </em>
                    )}
                  </div>
                  <span>{c.isi.pemberiNama ?? "—"}</span>
                </div>
                <div className="dk-ttd">
                  <span className="dk-meta">Dokter penjelas</span>
                  <div className="dk-ttd-ruang">
                    <em>Tanda tangan basah bila diperlukan</em>
                  </div>
                  <span>{c.dokterPenjelas?.nama ?? kop.namaDokter}</span>
                </div>
              </div>
              {c.hashIsi && (
                <p className="dk-meta">
                  Sidik isi (SHA-256): <span className="dk-mono">{c.hashIsi}</span>
                </p>
              )}
            </div>
          </Bagian>
        );
      })}
      <section className="dk-pengesahan">
        <p>
          Keputusan consent bersifat tetap setelah dicatat; perubahan keputusan dicatat sebagai entri baru dan
          ditampilkan berurutan di atas.
        </p>
      </section>
    </KerangkaDokumen>
  );
}

function info(s: string, isi: string | null) {
  return `${LABEL_STATUS_INFO[s as StatusInfo]}${isi ? `: ${isi}` : ""}`;
}

export function DokumenPasien({
  jenis,
  data,
  dicetak,
}: {
  jenis: "identitas" | "riwayat";
  data: DataDokumenPasien;
  dicetak: Date;
}) {
  const { kop, pasien: p } = data;
  const zona = zonaDari(kop);
  const umur = hitungUmur(p.tanggalLahir, dicetak, zona);
  const keterangan = !p.aktif ? (
    <KeteranganStatus nada="riwayat" judul="Pasien dinonaktifkan">
      {p.dinonaktifkanAlasan ? `Alasan: ${p.dinonaktifkanAlasan}` : null}
    </KeteranganStatus>
  ) : null;
  const identitas = (
    <Bagian judul="Identitas pasien" utuh>
      <Rincian
        baris={[
          ["Nama", p.nama],
          ["Nomor RM", p.nomorRm, { mono: true }],
          ["NIK", p.nik, { mono: true }],
          ["Tempat, tanggal lahir", [p.tempatLahir, formatTanggalIso(p.tanggalLahir)].filter(Boolean).join(", ")],
          ["Umur", formatUmur(umur)],
          ["Jenis kelamin", p.jenisKelamin ? JENIS_KELAMIN[p.jenisKelamin as keyof typeof JENIS_KELAMIN] : null],
          ["Agama", p.agama],
          ["Pekerjaan", p.pekerjaan],
          ["Status pernikahan", p.statusPernikahan],
          ["Jenis pasien", p.jenisPasien],
          ["Kontak", p.kontak],
          ["Alamat", p.alamat],
        ]}
      />
    </Bagian>
  );
  const riwayatKesehatan = (
    <Bagian judul="Riwayat kesehatan" utuh>
      <Rincian
        kolom={1}
        baris={[
          ["Alergi", info(p.alergiStatus, p.alergi)],
          ["Riwayat penyakit", info(p.riwayatPenyakitStatus, p.riwayatPenyakit)],
        ]}
      />
    </Bagian>
  );
  return (
    <KerangkaDokumen
      kop={kop}
      judul={JENIS_DOKUMEN[jenis].judul}
      nomor={p.nomorRm}
      status="FINAL"
      keteranganStatus={keterangan}
      dicetak={dicetak}
    >
      {jenis === "identitas" ? (
        <>
          {identitas}
          {riwayatKesehatan}
          <section className="dk-pengesahan">
            <p>
              Data pasien per {waktuLengkap(p.updatedAt, zona)}. Terdaftar sejak {formatTanggal(p.createdAt, zona)}.
            </p>
          </section>
        </>
      ) : (
        <>
          <Bagian judul="Pasien" utuh>
            <Rincian
              kolom={3}
              baris={[
                ["Nama", p.nama],
                ["Nomor RM", p.nomorRm, { mono: true }],
                ["Tanggal lahir", formatTanggalIso(p.tanggalLahir)],
              ]}
            />
            <Rincian kolom={1} baris={[["Alergi", info(p.alergiStatus, p.alergi)]]} />
          </Bagian>
          <Bagian judul={`Riwayat pemeriksaan (${p.pemeriksaan.length} kunjungan)`}>
            {p.pemeriksaan.length === 0 ? (
              <Teks isi={null} kosongTeks="Belum ada pemeriksaan" />
            ) : (
              <table className="dk-tabel">
                <thead>
                  <tr>
                    <th style={{ width: "8mm" }}>Ke</th>
                    <th style={{ width: "26mm" }}>Tanggal</th>
                    <th style={{ width: "20mm" }}>Status</th>
                    <th>Diagnosis</th>
                    <th>Tindakan</th>
                    <th style={{ width: "24mm" }}>Kontrol</th>
                  </tr>
                </thead>
                <tbody>
                  {p.pemeriksaan.map((k) => {
                    const v = k.versiAktif;
                    const resmi = k.status !== "DRAF" && v;
                    return (
                      <tr key={k.id}>
                        <td className="dk-angka">{k.nomorKunjungan}</td>
                        <td>{formatTanggal(k.waktuKunjungan, zona, "pendek")}</td>
                        <td>
                          <span className="dk-label">
                            {k.status === "DRAF" ? "Draf" : k.status === "BATAL" ? "Batal" : "Final"}
                          </span>
                          {resmi && v.jenis === "KOREKSI" ? <div className="dk-meta">dikoreksi</div> : null}
                        </td>
                        <td>
                          {!resmi
                            ? "—"
                            : v.diagnosis.length === 0
                              ? "—"
                              : v.diagnosis.map((x) => (
                                  <div key={x.icdKode}>
                                    <span className="dk-kode">{x.icdKode}</span> {x.icdNama}
                                  </div>
                                ))}
                        </td>
                        <td>
                          {!resmi || v.tindakan.length === 0
                            ? "—"
                            : v.tindakan.map((t, i) => (
                                <div key={i}>
                                  {t.nama}
                                  {t.gigiFdi ? ` (gigi ${t.gigiFdi})` : ""}
                                  {t.jumlah > 1 ? ` ×${t.jumlah}` : ""}
                                </div>
                              ))}
                        </td>
                        <td>
                          {!resmi || !v.tindakLanjut
                            ? "—"
                            : v.tindakLanjut.tidakAda
                              ? "Tidak ada"
                              : v.tindakLanjut.tanggalKontrol
                                ? formatTanggalIso(v.tindakLanjut.tanggalKontrol, "pendek")
                                : "Ada instruksi"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Bagian>
          <section className="dk-pengesahan">
            <p>
              Kunjungan berstatus draf tidak menampilkan isi klinis karena belum disahkan. Untuk isi lengkap setiap
              kunjungan, cetak dokumen rekam medis per kunjungan.
            </p>
          </section>
        </>
      )}
    </KerangkaDokumen>
  );
}
