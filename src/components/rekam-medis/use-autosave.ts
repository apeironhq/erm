"use client";

import * as React from "react";
import { aksiSimpanDraf } from "@/app/(app)/rekam-medis/actions";
import { keInputDraf, type IsiWorkspace } from "./tipe";

export type StatusSimpan =
  | { jenis: "tersimpan"; waktu: string }
  | { jenis: "belum" }
  | { jenis: "menyimpan" }
  | { jenis: "gagal"; pesan: string; field?: Record<string, string> }
  | { jenis: "konflik"; pesan: string };

const JEDA_MS = 1500;

function gagalSimpan(s: StatusSimpan) {
  return s.jenis === "gagal" || s.jenis === "konflik";
}

export function useAutosave(id: string, revisiAwal: number, disimpanAt: string, aktif: boolean) {
  const revisi = React.useRef(revisiAwal);
  const isiRef = React.useRef<IsiWorkspace | null>(null);
  const lokal = React.useRef(0);
  const terkirim = React.useRef(0);
  const berjalan = React.useRef(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const ulang = React.useRef<() => void>(() => {});
  const [status, setStatus] = React.useState<StatusSimpan>({ jenis: "tersimpan", waktu: disimpanAt });
  const statusRef = React.useRef<StatusSimpan>({ jenis: "tersimpan", waktu: disimpanAt });
  const atur = React.useCallback((s: StatusSimpan) => {
    statusRef.current = s;
    setStatus(s);
  }, []);

  const simpan = React.useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!aktif || !isiRef.current || statusRef.current.jenis === "konflik") return;
    if (berjalan.current || lokal.current === terkirim.current) return;
    const target = lokal.current;
    berjalan.current = true;
    atur({ jenis: "menyimpan" });
    try {
      const r = await aksiSimpanDraf(id, revisi.current, keInputDraf(isiRef.current));
      if (r.ok && r.revisi) {
        revisi.current = r.revisi;
        terkirim.current = target;
        atur(lokal.current === target ? { jenis: "tersimpan", waktu: r.disimpanAt! } : { jenis: "belum" });
      } else if (r.konflik) {
        atur({ jenis: "konflik", pesan: r.error ?? "Data telah diubah di tempat lain." });
      } else {
        atur({ jenis: "gagal", pesan: r.error ?? "Gagal menyimpan.", field: r.fieldErrors });
      }
    } catch {
      atur({ jenis: "gagal", pesan: "Gagal menyimpan. Periksa koneksi ke server lokal lalu coba lagi." });
    } finally {
      berjalan.current = false;
    }
    if (lokal.current !== terkirim.current && statusRef.current.jenis === "belum") {
      timer.current = setTimeout(() => ulang.current(), 300);
    }
  }, [aktif, atur, id]);

  React.useEffect(() => {
    ulang.current = () => void simpan();
  }, [simpan]);

  const ubah = React.useCallback(
    (isi: IsiWorkspace) => {
      isiRef.current = isi;
      if (!aktif) return;
      lokal.current++;
      const kini = statusRef.current.jenis;
      if (kini !== "konflik" && kini !== "menyimpan") atur({ jenis: "belum" });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void simpan(), JEDA_MS);
    },
    [aktif, atur, simpan],
  );

  const daftarkan = React.useCallback((isi: IsiWorkspace) => {
    isiRef.current = isi;
  }, []);

  React.useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") void simpan();
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [simpan]);

  const flush = React.useCallback(async () => {
    for (let i = 0; i < 100; i++) {
      if (berjalan.current) {
        await new Promise((r) => setTimeout(r, 100));
        continue;
      }
      if (lokal.current === terkirim.current) return true;
      if (statusRef.current.jenis === "konflik") return false;
      await simpan();
      if (gagalSimpan(statusRef.current)) return false;
    }
    return false;
  }, [simpan]);

  const revisiKini = React.useCallback(() => revisi.current, []);

  return { status, ubah, simpan, daftarkan, flush, revisiKini };
}
