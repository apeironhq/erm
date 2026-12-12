import { formatAngka, formatRupiah } from "@/lib/format";

/**
 * Angka ringkasan. Dulu dihitung naik dari 0 selama 0,9 detik setiap kali halaman dibuka, dengan render ulang React
 * di setiap frame; akibatnya data baru terbaca ±1 detik setelah halaman sebenarnya sudah siap (FINAL_OPTIMIZATION_REPORT).
 * Kini nilai akhir langsung tampil. Atribut data-selesai dipertahankan untuk pengujian.
 */
export function AngkaBerjalan({ nilai, rupiah }: { nilai: number; rupiah?: boolean }) {
  return (
    <span data-nilai data-selesai>
      {rupiah ? formatRupiah(nilai) : formatAngka(nilai)}
    </span>
  );
}
