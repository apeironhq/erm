import * as React from "react";
import { BUTIR_PENJELASAN, LABEL_JALUR, LABEL_KEPUTUSAN, labelHubungan } from "@/lib/consent";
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
  nomorDokumen,
  Odontogram,
  Pembayaran,
  Pengesahan,
  Rencana,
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

type EntriConsent = DataDokumenConsent["rantai"]["urutan"][number];

function nilaiButir(isi: EntriConsent["isi"], kunci: (typeof BUTIR_PENJELASAN)[number]["kunci"]): React.ReactNode {
  if (kunci === "tindakan") {
    const tindakan = isi.tindakan.join(", ");
    if (!tindakan && !isi.tataCara) return null;
    return (
      <>
        {tindakan}
        {isi.tataCara && <div className="dk-meta">Tata cara: {isi.tataCara}</div>}
      </>
    );
  }
  return isi[kunci];
}

/** Bagian C formulir: butir informasi yang dijelaskan, dengan kotak paraf untuk diparaf di kertas. */
function TabelPenjelasan({ isi }: { isi: EntriConsent["isi"] }) {
  return (
    <table className="dk-tabel dk-tabel-consent">
      <thead>
        <tr>
          <th className="dk-no">No</th>
          <th className="dk-butir">Informasi</th>
          <th>Penjelasan</th>
          <th className="dk-paraf-kol">Paraf</th>
        </tr>
      </thead>
      <tbody>
        {BUTIR_PENJELASAN.map((b, i) => {
          const nilai = nilaiButir(isi, b.kunci);
          return (
            <tr key={b.kunci}>
              <td className="dk-no">{i + 1}</td>
              <td className="dk-butir">{b.judul}</td>
              <td className="dk-teks-sel">{nilai || <span className="dk-isian-kosong" />}</td>
              <td className="dk-paraf-kol">
                <span className="dk-paraf" />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const PERNYATAAN_SETUJU =
  "Saya telah menerima penjelasan di atas dengan bahasa yang saya pahami, telah diberi kesempatan bertanya, dan pertanyaan saya telah dijawab. Dengan ini saya MENYETUJUI dilakukannya tindakan tersebut. Saya memahami persetujuan ini dapat saya tarik secara tertulis sebelum tindakan dimulai.";
const PERNYATAAN_MENOLAK =
  "Saya telah menerima penjelasan di atas mengenai diagnosis, tindakan yang dianjurkan, tujuan, risiko, alternatif, serta risiko bila tindakan tidak dilakukan. Dengan kesadaran penuh, saya MENOLAK tindakan tersebut dan memahami bahwa akibat penolakan ini menjadi tanggung jawab saya. Saya tetap dapat kembali berkonsultasi kapan saja.";
const PERNYATAAN_TARIK =
  "Saya menarik kembali persetujuan yang pernah saya berikan untuk tindakan tersebut di atas, sebelum tindakan dimulai.";

function TandaTanganConsent({
  c,
  ttd,
  kop,
}: {
  c: EntriConsent;
  ttd: DataDokumenConsent["ttd"];
  kop: DataDokumenConsent["kop"];
}) {
  const dokter = c.dokterPenjelas?.nama ?? kop.namaDokter;
  return (
    <div className="dk-ttd-blok">
      <div className="dk-ttd-baris" data-kolom="3">
        <div className="dk-ttd">
          <span className="dk-meta">Pasien/Wali</span>
          <div className="dk-ttd-ruang">
            {ttd.get(c.id) ? (
              <img src={ttd.get(c.id)} alt={`Tanda tangan ${c.isi.pemberiNama ?? "pasien/wali"}`} />
            ) : c.keputusan && c.isi.metodeBukti === "TANDA_TANGAN_LAYAR" ? (
              <em>Tanda tangan tidak tersedia</em>
            ) : null}
          </div>
          <span>({c.isi.pemberiNama ?? "………………………"})</span>
        </div>
        <div className="dk-ttd">
          <span className="dk-meta">Dokter gigi</span>
          <div className="dk-ttd-ruang" />
          <span>({dokter})</span>
        </div>
        <div className="dk-ttd">
          <span className="dk-meta">Saksi (tenaga kesehatan)</span>
          <div className="dk-ttd-ruang" />
          <span>({c.isi.saksiNama ?? "………………………"})</span>
        </div>
      </div>
    </div>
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
  const awal = rantai.urutan[0];
  const menolak = awal?.keputusan === "MENOLAK";
  return (
    <KerangkaDokumen
      kop={kop}
      judul={menolak ? "Penolakan tindakan kedokteran gigi" : "Persetujuan tindakan kedokteran gigi"}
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
      <Bagian utuh>
        <Rincian
          kolom={3}
          baris={[
            ["No. rekam medis", id.nomorRm, { mono: true }],
            ["Nama pasien", id.nama],
            ["Tanggal lahir pasien", formatTanggalIso(id.tanggalLahir)],
          ]}
        />
      </Bagian>
      {rantai.urutan.map((c, i) => {
        const penarikan = !!c.consentSebelumnyaId;
        const dokter = c.dokterPenjelas ?? { nama: kop.namaDokter, sip: kop.sip };
        const waktu = c.diputuskanAt ? waktuLengkap(c.diputuskanAt, zona) : null;
        const pernyataan = penarikan
          ? PERNYATAAN_TARIK
          : c.keputusan === "MENOLAK"
            ? PERNYATAAN_MENOLAK
            : c.keputusan === "TIDAK_DIPERLUKAN"
              ? null
              : PERNYATAAN_SETUJU;
        return (
          <React.Fragment key={c.id}>
            {penarikan && (
              <Bagian judul={`Penarikan persetujuan${rantai.urutan.length > 2 ? ` ${i}` : ""}`} utuh>
                <p className="dk-teks">{PERNYATAAN_TARIK}</p>
              </Bagian>
            )}
            {!penarikan && (
              <>
                <Bagian judul="A. Pemberi penjelasan" utuh>
                  <Rincian
                    kolom={3}
                    baris={[
                      ["Dokter gigi", dokter.nama],
                      ["No. SIP", dokter.sip, { mono: true }],
                      ["Tanggal/Jam", waktu],
                    ]}
                  />
                </Bagian>
                <Bagian judul={menolak ? "B. Pasien/Wali" : "B. Penerima penjelasan / pemberi persetujuan"} utuh>
                  <Rincian
                    baris={[
                      ["Nama", c.isi.pemberiNama],
                      ["Tanggal lahir", c.isi.pemberiTglLahir ? formatTanggalIso(c.isi.pemberiTglLahir) : null],
                      ["Hubungan dengan pasien", labelHubungan(c.isi)],
                      ...(c.isi.pemberiHubungan === "WALI" ? [["Nama pasien", id.nama] as BarisRincian] : []),
                    ]}
                  />
                </Bagian>
                <Bagian judul="C. Informasi yang dijelaskan">
                  <TabelPenjelasan isi={c.isi} />
                </Bagian>
              </>
            )}
            <Bagian judul={penarikan ? undefined : "D. Pernyataan"} utuh>
              {pernyataan && !penarikan && <p className="dk-teks">{pernyataan}</p>}
              {c.keputusan === "TIDAK_DIPERLUKAN" && (
                <p className="dk-teks">Consent dinyatakan tidak diperlukan. Alasan: {c.alasan ?? "tidak dicatat"}</p>
              )}
              {c.keputusan !== "TIDAK_DIPERLUKAN" && <TandaTanganConsent c={c} ttd={ttd} kop={kop} />}
              <div className="dk-pencatatan">
                <span className="dk-meta">Catatan pencatatan di aplikasi</span>
                <Rincian
                  kolom={3}
                  baris={[
                    ["Keputusan", c.keputusan ? LABEL_KEPUTUSAN[c.keputusan] : "Belum diputuskan"],
                    ["Waktu keputusan", waktu],
                    ["Dicatat melalui", c.dicatatMelalui ? LABEL_JALUR[c.dicatatMelalui] : null],
                    [
                      "Metode bukti",
                      <KeteranganMetode key="m" metode={c.isi.metodeBukti} keterangan={c.isi.buktiKeterangan} />,
                    ],
                    ...(c.alasan && c.keputusan !== "TIDAK_DIPERLUKAN" ? [["Alasan", c.alasan] as BarisRincian] : []),
                  ]}
                />
                {c.hashIsi && (
                  <p className="dk-meta">
                    Sidik isi (SHA-256): <span className="dk-mono">{c.hashIsi}</span>
                  </p>
                )}
              </div>
            </Bagian>
          </React.Fragment>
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
                              : v.diagnosis.map((x, i) => (
                                  <div key={i}>
                                    {x.icdKode && <span className="dk-kode">{x.icdKode}</span>} {x.icdNama}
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
