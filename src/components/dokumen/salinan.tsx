import { JENIS_KELAMIN, LABEL_STATUS_INFO, type StatusInfo } from "@/lib/schemas/pasien";
import { formatTanggal, formatTanggalIso, formatUmur, hitungUmur } from "@/lib/time";
import { BATAS_SALINAN, type DataSalinanRekamMedis } from "@/server/dokumen";
import {
  Anamnesis,
  Diagnosis,
  dokterDari,
  Odontogram,
  Pembayaran,
  Pengesahan,
  Rencana,
  RingkasanConsent,
  TindakLanjut,
  Tindakan,
} from "./bagian-medis";
import { Bagian, KerangkaDokumen, KeteranganStatus, Rincian, waktuLengkap, zonaDari } from "./kerangka";

const info = (s: string, isi: string | null) => `${LABEL_STATUS_INFO[s as StatusInfo]}${isi ? `: ${isi}` : ""}`;

/**
 * Salinan rekam medis lengkap satu pasien (EXPORT_AUDIT.md E7): identitas, daftar kunjungan, lalu isi setiap
 * kunjungan final dari versi berlaku, masing-masing mulai di halaman baru dengan pengesahannya sendiri.
 */
export function DokumenSalinan({ data, dicetak }: { data: DataSalinanRekamMedis; dicetak: Date }) {
  const { kop, pasien: p, kamus, kunjungan } = data;
  const zona = zonaDari(kop);
  const dikecualikan = [
    data.batal ? `${data.batal} kunjungan batal` : null,
    data.draf ? `${data.draf} draf yang belum disahkan` : null,
  ].filter(Boolean);

  return (
    <KerangkaDokumen
      kop={kop}
      judul="Salinan rekam medis"
      nomor={p.nomorRm}
      status="FINAL"
      dicetak={dicetak}
      keteranganStatus={
        <KeteranganStatus nada="riwayat" judul={`Salinan ${kunjungan.length} kunjungan final`}>
          Isi setiap kunjungan diambil dari versi yang berlaku.
          {dikecualikan.length ? ` Tidak termasuk ${dikecualikan.join(" dan ")}.` : ""}
          {data.terpotong
            ? ` Hanya ${BATAS_SALINAN} kunjungan terlama yang dimuat; cetak kunjungan berikutnya per kunjungan.`
            : ""}
        </KeteranganStatus>
      }
    >
      <Bagian judul="Identitas pasien" utuh>
        <Rincian
          baris={[
            ["Nama", p.nama],
            ["Nomor RM", p.nomorRm, { mono: true }],
            ["NIK", p.nik, { mono: true }],
            ["Tempat, tanggal lahir", [p.tempatLahir, formatTanggalIso(p.tanggalLahir)].filter(Boolean).join(", ")],
            ["Umur", formatUmur(hitungUmur(p.tanggalLahir, dicetak, zona))],
            ["Jenis kelamin", p.jenisKelamin ? JENIS_KELAMIN[p.jenisKelamin as keyof typeof JENIS_KELAMIN] : null],
            ["Jenis pasien", p.jenisPasien],
            ["Kontak", p.kontak],
            ["Alamat", p.alamat],
            ["Alergi", info(p.alergiStatus, p.alergi)],
            ["Riwayat penyakit", info(p.riwayatPenyakitStatus, p.riwayatPenyakit)],
          ]}
        />
      </Bagian>

      <Bagian judul="Daftar kunjungan dalam salinan" utuh>
        {kunjungan.length === 0 ? (
          <p className="dk-kosong">Belum ada kunjungan final.</p>
        ) : (
          <table className="dk-tabel" data-salinan-kunjungan={kunjungan.length}>
            <thead>
              <tr>
                <th style={{ width: "10mm" }}>Ke</th>
                <th style={{ width: "34mm" }}>Tanggal</th>
                <th style={{ width: "18mm" }}>Versi</th>
                <th>Diagnosis utama</th>
                <th style={{ width: "36mm" }}>Disahkan</th>
              </tr>
            </thead>
            <tbody>
              {kunjungan.map((d) => {
                const utama = d.isi.diagnosis.find((x) => x.peran === "UTAMA");
                return (
                  <tr key={d.pemeriksaan.id}>
                    <td className="dk-angka">{d.pemeriksaan.nomorKunjungan}</td>
                    <td>{formatTanggal(new Date(d.pemeriksaan.waktuKunjungan), zona, "pendek")}</td>
                    <td>
                      {d.versi.nomor}
                      {d.versi.jenis === "KOREKSI" ? " (koreksi)" : ""}
                    </td>
                    <td>
                      {utama ? (
                        <>
                          {utama.icdKode && <span className="dk-kode">{utama.icdKode}</span>} {utama.icdNama}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>{d.versi.disahkanAt ? formatTanggal(new Date(d.versi.disahkanAt), zona, "pendek") : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Bagian>

      {kunjungan.map((d) => {
        const dokter = dokterDari(d, kop);
        return (
          <section
            key={d.pemeriksaan.id}
            className="dk-kunjungan"
            data-kunjungan-salinan={d.pemeriksaan.nomorKunjungan}
          >
            <header className="dk-kunjungan-kepala">
              <h2>
                Kunjungan ke-{d.pemeriksaan.nomorKunjungan} &middot;{" "}
                {formatTanggal(new Date(d.pemeriksaan.waktuKunjungan), zona)}
              </h2>
              <Rincian
                kolom={3}
                baris={[
                  ["Waktu kunjungan", waktuLengkap(d.pemeriksaan.waktuKunjungan, zona)],
                  ["Versi catatan", `${d.versi.nomor}${d.versi.jenis === "KOREKSI" ? " (koreksi)" : ""}`],
                  ["Dokter pemeriksa", dokter.nama],
                ]}
              />
            </header>
            <Anamnesis d={d} />
            <Diagnosis d={d} />
            <Rencana d={d} />
            <Odontogram d={d} kamus={kamus} ringkas />
            <RingkasanConsent d={d} zona={zona} />
            <TindakLanjut d={d} />
            <Tindakan d={d} />
            <Pembayaran d={d} zona={zona} />
            <Pengesahan d={d} kop={kop} status="FINAL" zona={zona} />
          </section>
        );
      })}
    </KerangkaDokumen>
  );
}
