import * as React from "react";
import { LogoMark } from "@/components/brand/logo";
import { formatJam, formatTanggal, isZonaPraktik, ZONA_DEFAULT, type ZonaPraktik } from "@/lib/time";
import type { KopDokumen, StatusDokumen } from "@/server/dokumen";

function stringCss(s: string) {
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/</g, "\\3C ").replace(/\n/g, " ")}"`;
}

export function zonaDari(kop: KopDokumen): ZonaPraktik {
  return isZonaPraktik(kop.zona) ? kop.zona : ZONA_DEFAULT;
}

export function waktuLengkap(iso: string | Date, zona: ZonaPraktik) {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return `${formatTanggal(d, zona)} pukul ${formatJam(d, zona)}`;
}

const TANDA_AIR: Partial<Record<StatusDokumen, string>> = {
  DRAF: "DRAF",
  BATAL: "DIBATALKAN",
  DIGANTIKAN: "DIGANTIKAN",
};

type Props = {
  kertas?: "a4" | "a5" | "a4-lanskap";
  kop: KopDokumen;
  judul: string;
  nomor: string;
  /** Nomor dokumen ditulis huruf mono; matikan untuk teks biasa seperti periode laporan. */
  nomorMono?: boolean;
  status: StatusDokumen;
  keteranganStatus?: React.ReactNode;
  dicetak: Date;
  children: React.ReactNode;
};

export function KerangkaDokumen({
  kertas = "a4",
  kop,
  judul,
  nomor,
  nomorMono = true,
  status,
  keteranganStatus,
  dicetak,
  children,
}: Props) {
  const zona = zonaDari(kop);
  const tandaAir = TANDA_AIR[status];
  const kakiKiri = `${kop.namaPraktik} \u00B7 ${judul} \u00B7 ${nomor}${tandaAir ? ` \u00B7 ${tandaAir}` : ""}`;
  const halaman =
    kertas === "a5"
      ? "@page { size: A5; margin: 11mm 11mm 14mm; } "
      : kertas === "a4-lanskap"
        ? "@page { size: A4 landscape; margin: 13mm 14mm 15mm; } "
        : "";
  const css = `${halaman}@page { @bottom-left { content: ${stringCss(kakiKiri)}; font-family: "Plus Jakarta Sans", sans-serif; font-size: 7.5pt; color: #526266; vertical-align: top; padding-top: 3mm; } @bottom-right { content: "Halaman " counter(page) " dari " counter(pages); font-family: "Plus Jakarta Sans", sans-serif; font-size: 7.5pt; color: #526266; vertical-align: top; padding-top: 3mm; } }`;
  return (
    <article className="dk-dokumen" data-dokumen-status={status} data-kertas={kertas}>
      <style dangerouslySetInnerHTML={{ __html: css }} />
      {tandaAir && (
        <div className="dk-tanda-air" aria-hidden>
          <span>{tandaAir}</span>
        </div>
      )}
      <div className="dk-isi">
        <header className="dk-kop">
          {kop.logo ? (
            <img src={kop.logo} alt="" className="dk-logo" />
          ) : (
            <span className="dk-logo-tanda">
              <LogoMark className="text-white" />
            </span>
          )}
          <div>
            <div className="dk-praktik">{kop.namaPraktik}</div>
            <div className="dk-alamat">
              {kop.alamatPraktik}
              {kop.teleponPraktik ? ` \u00B7 Telp. ${kop.teleponPraktik}` : ""}
            </div>
          </div>
          <div className="dk-judul-dok">
            <h1>{judul}</h1>
            <div className={nomorMono ? "dk-meta dk-mono" : "dk-meta"}>{nomor}</div>
            <div className="dk-meta">Dicetak {waktuLengkap(dicetak, zona)}</div>
          </div>
        </header>
        {keteranganStatus}
        {children}
      </div>
    </article>
  );
}

export function KeteranganStatus({
  nada,
  judul,
  children,
}: {
  nada: "draf" | "batal" | "riwayat";
  judul: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="dk-status" data-nada={nada} role="note">
      <div>
        <strong>{judul}</strong>
        {children && <div>{children}</div>}
      </div>
    </div>
  );
}

export function Bagian({ judul, utuh, children }: { judul?: string; utuh?: boolean; children: React.ReactNode }) {
  return (
    <section className="dk-bagian" data-utuh={utuh ? "" : undefined}>
      {judul && <h2>{judul}</h2>}
      {children}
    </section>
  );
}

export type BarisRincian = [label: string, nilai: React.ReactNode, opsi?: { mono?: boolean }];

function kosong(v: React.ReactNode) {
  return v === null || v === undefined || v === "" || v === false;
}

export function Rincian({ baris, kolom = 2 }: { baris: BarisRincian[]; kolom?: 1 | 2 | 3 }) {
  return (
    <dl className="dk-rincian" data-kolom={kolom}>
      {baris.map(([label, nilai, opsi]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd className={opsi?.mono && !kosong(nilai) ? "dk-mono" : undefined}>
            {kosong(nilai) ? <span className="dk-kosong">Tidak diisi</span> : nilai}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Teks({ isi, kosongTeks = "Tidak diisi" }: { isi: string | null | undefined; kosongTeks?: string }) {
  return isi?.trim() ? <p className="dk-teks">{isi}</p> : <p className="dk-teks dk-kosong">{kosongTeks}</p>;
}
