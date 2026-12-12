import {
  BookOpen,
  ClipboardList,
  DatabaseBackup,
  HardDrive,
  KeyRound,
  LifeBuoy,
  ReceiptText,
  Rocket,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { cn } from "@/lib/cn";

type Bagian = { id: string; judul: string; ikon: LucideIcon; isi: React.ReactNode };

function Tautan({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="font-medium text-primary-text hover:underline">
      {children}
    </Link>
  );
}

function Langkah({ children }: { children: React.ReactNode }) {
  return <ol className="flex list-decimal flex-col gap-2 pl-5 marker:text-muted-foreground">{children}</ol>;
}

function Butir({ children }: { children: React.ReactNode }) {
  return <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-muted-foreground">{children}</ul>;
}

const BAGIAN: Bagian[] = [
  {
    id: "perangkat",
    judul: "Persyaratan perangkat",
    ikon: HardDrive,
    isi: (
      <Butir>
        <li>Windows 10 atau Windows 11 64-bit.</li>
        <li>
          Memori (RAM) minimal 8 GB. Saat berjalan, aplikasi dan database memakai sekitar 1 GB memori. Komputer dengan
          RAM 4 GB belum diuji.
        </li>
        <li>
          Ruang kosong minimal 5 GB di drive data (biasanya drive C). Di bawah 5 GB, status bar menampilkan peringatan.
          Di bawah 2 GB, backup, pembaruan, dan database dapat gagal.
        </li>
        <li>
          Aktifkan BitLocker pada drive data dan simpan backup di drive lain atau media eksternal agar data tetap aman
          bila komputer rusak atau hilang.
        </li>
      </Butir>
    ),
  },
  {
    id: "mulai",
    judul: "Penyiapan pertama",
    ikon: Rocket,
    isi: (
      <>
        <p>Saat pertama dibuka, aplikasi meminta lima langkah penyiapan:</p>
        <Langkah>
          <li>
            <strong className="font-semibold">Dokter dan praktik.</strong> Nama dan gelar, nomor STR dan SIP, nama,
            alamat, dan zona waktu praktik.
          </li>
          <li>
            <strong className="font-semibold">Nomor rekam medis.</strong> Bentuk nomor RM untuk pasien baru.
          </li>
          <li>
            <strong className="font-semibold">Akun dan keamanan.</strong> Username, kata sandi masuk, dan kata sandi
            backup. Kata sandi backup diperlukan untuk memulihkan data di komputer lain.
          </li>
          <li>
            <strong className="font-semibold">Kode pemulihan.</strong> Kode ini hanya tampil sekali. Catat dan simpan
            terpisah dari komputer, karena kode ini satu-satunya cara membuat kata sandi baru bila lupa.
          </li>
          <li>
            <strong className="font-semibold">Tinjau.</strong> Periksa kembali data sebelum menyelesaikan penyiapan.
          </li>
        </Langkah>
        <p>
          Setelah itu, lengkapi kartu Persiapan praktik di <Tautan href="/dashboard">Dashboard</Tautan>: impor daftar
          diagnosis, isi tarif tindakan dan kamus kondisi gigi di <Tautan href="/master">Data Master</Tautan>, lalu
          pilih folder backup di drive lain.
        </p>
      </>
    ),
  },
  {
    id: "pemeriksaan",
    judul: "Pemeriksaan harian",
    ikon: ClipboardList,
    isi: (
      <>
        <Langkah>
          <li>
            Cari pasien dengan <kbd className="rounded border border-border px-1 font-mono text-caption">Ctrl K</kbd>{" "}
            (nama, nomor RM, atau NIK), atau daftarkan lewat <Tautan href="/pasien">Data Pasien</Tautan>.
          </li>
          <li>Buka pasien, pilih Pemeriksaan baru, lalu Mulai pemeriksaan.</li>
          <li>
            Isi tab secara berurutan: Identitas (tinjau alergi dan riwayat penyakit), Anamnesis, Odontogram, Informed
            Consent, Tindak Lanjut, dan Tindakan. Draf tersimpan otomatis. Tekan{" "}
            <kbd className="rounded border border-border px-1 font-mono text-caption">Ctrl S</kbd> untuk menyimpan
            seketika.
          </li>
          <li>
            Untuk tindakan yang memerlukan persetujuan, buka Informed Consent, isi penjelasan, lalu pilih Tampilkan ke
            pasien agar pasien atau wali membaca dan menandatangani di layar.
          </li>
          <li>
            Tekan Finalisasi. Aplikasi menampilkan daftar yang belum lengkap, misalnya riwayat belum ditinjau, diagnosis
            belum ada, atau tindakan yang belum memiliki persetujuan. Setelah disahkan, isi pemeriksaan terkunci.
          </li>
        </Langkah>
        <p>
          Tindakan atau diagnosis yang terhapus tanpa sengaja dapat dikembalikan dengan Urungkan pada pemberitahuan yang
          muncul.
        </p>
      </>
    ),
  },
  {
    id: "setelah",
    judul: "Pembayaran, dokumen, dan koreksi",
    ikon: ReceiptText,
    isi: (
      <Butir>
        <li>
          Tagihan dibuat di bagian Pembayaran kunjungan pada tab Tindakan. Tarif terisi dari Data Master dan dapat
          disesuaikan. Setelah pemeriksaan difinalisasi, perubahan pembayaran memerlukan alasan.
        </li>
        <li>
          Dokumen seperti rekam medis, resume medis, informed consent, dan bukti pembayaran dibuka dari tombol Dokumen
          di kepala pemeriksaan, lalu dapat dicetak atau disimpan sebagai PDF.
        </li>
        <li>
          Pemeriksaan yang sudah final tidak diubah langsung. Gunakan Buat koreksi: versi lama tetap tersimpan dan dapat
          dilihat lewat Riwayat versi.
        </li>
        <li>Pemeriksaan yang tidak jadi dilakukan dapat dibatalkan dengan alasan. Isinya tidak dihapus.</li>
      </Butir>
    ),
  },
  {
    id: "backup",
    judul: "Backup dan pemulihan",
    ikon: DatabaseBackup,
    isi: (
      <Butir>
        <li>
          Backup otomatis dibuat sekali sehari saat aplikasi berjalan. Atur folder dan jumlah backup yang disimpan di{" "}
          <Tautan href="/pengaturan?bagian=backup">Pengaturan › Backup & pemulihan</Tautan>.
        </li>
        <li>
          Pilih folder di drive lain atau media eksternal. Backup di drive yang sama tidak melindungi data bila disk
          rusak.
        </li>
        <li>Gunakan Cadangkan sekarang sebelum memperbarui Windows atau memindahkan komputer.</li>
        <li>
          Pulihkan data mengganti seluruh data di komputer ini dengan isi backup dan memerlukan kata sandi backup.
          Sesekali coba pulihkan di komputer lain untuk memastikan backup dapat dibuka.
        </li>
      </Butir>
    ),
  },
  {
    id: "keamanan",
    judul: "Keamanan sesi",
    ikon: KeyRound,
    isi: (
      <Butir>
        <li>
          Aplikasi terkunci sendiri setelah tidak ada aktivitas (bawaan 10 menit). Waktunya dapat diubah di{" "}
          <Tautan href="/pengaturan?bagian=keamanan">Pengaturan › Keamanan</Tautan>.
        </li>
        <li>Saat meninggalkan meja, pilih Kunci sesi dari menu nama dokter di kanan atas.</li>
        <li>
          Saat consent ditampilkan ke pasien, tetap dampingi pasien. Tombol Kembalikan ke dokter membuka kembali rekam
          medis tanpa kata sandi, jadi perangkat jangan ditinggal bersama pasien.
        </li>
        <li>
          Lupa kata sandi: pada halaman masuk pilih Lupa kata sandi?, lalu masukkan kode pemulihan untuk membuat kata
          sandi baru.
        </li>
      </Butir>
    ),
  },
  {
    id: "masalah",
    judul: "Bila terjadi masalah",
    ikon: LifeBuoy,
    isi: (
      <Butir>
        <li>
          <strong className="font-semibold">Database tidak terhubung.</strong> Aplikasi mencoba memulihkan sendiri. Bila
          layar galat muncul, baca penyebab yang tertulis lalu tekan Coba lagi. Bila tetap gagal, tutup dan buka kembali
          aplikasi.
        </li>
        <li>
          <strong className="font-semibold">Ruang disk hampir habis.</strong> Hapus atau pindahkan berkas yang tidak
          diperlukan dari drive data. Ruang tersisa terlihat di{" "}
          <Tautan href="/pengaturan?bagian=database">Pengaturan › Status database</Tautan>.
        </li>
        <li>
          <strong className="font-semibold">Pembaruan.</strong> Aplikasi memeriksa pembaruan sendiri. Pemeriksaan manual
          tersedia di <Tautan href="/pengaturan?bagian=tentang">Pengaturan › Tentang & pembaruan</Tautan>. Buat backup
          sebelum memasang pembaruan.
        </li>
      </Butir>
    ),
  },
];

export default async function PanduanPage({ searchParams }: { searchParams: Promise<{ bagian?: string }> }) {
  const { bagian: diminta } = await searchParams;
  // Seperti Pengaturan: satu bagian per tampilan, dipilih dari daftar di samping lewat ?bagian=.
  const b = BAGIAN.find((x) => x.id === diminta) ?? BAGIAN[0];
  return (
    <>
      <PageHeader
        title="Panduan"
        description="Ringkasan cara memakai BrinaDental ERM, dari penyiapan sampai pemulihan data."
      />
      <div className="grid gap-6 md:grid-cols-[248px_minmax(0,1fr)]">
        <nav
          aria-label="Isi panduan"
          className="flex flex-wrap gap-1 rounded-panel border border-border bg-surface p-3 md:sticky md:top-0 md:flex-col md:self-start"
        >
          {BAGIAN.map((x) => {
            const pilih = x.id === b.id;
            return (
              <Link
                key={x.id}
                href={`/panduan?bagian=${x.id}`}
                aria-current={pilih ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-full px-3.5 py-2 text-body font-medium transition-colors",
                  pilih
                    ? "bg-primary-fill text-primary-on"
                    : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                )}
              >
                <x.ikon aria-hidden className="size-[18px] shrink-0" />
                {x.judul}
              </Link>
            );
          })}
        </nav>
        <div className="flex min-w-0 flex-col gap-5">
          <section
            aria-labelledby={`judul-${b.id}`}
            className="flex flex-col gap-6 rounded-panel border border-border bg-surface p-6 lg:p-7"
          >
            <h2 id={`judul-${b.id}`} className="text-section font-semibold tracking-[-0.01em]">
              {b.judul}
            </h2>
            {/* Lebar baris dibatasi agar teks panjang tetap nyaman dibaca, sementara kartu mengisi lebar seperti Pengaturan. */}
            <div className="flex max-w-[75ch] flex-col gap-3 text-body leading-relaxed">{b.isi}</div>
          </section>
          <p className="flex items-center gap-2 text-caption text-muted-foreground">
            <BookOpen aria-hidden className="size-3.5" /> Panduan ini mengikuti versi aplikasi yang terpasang.
          </p>
        </div>
      </div>
    </>
  );
}
