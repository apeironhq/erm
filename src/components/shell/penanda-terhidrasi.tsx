"use client";

import * as React from "react";

/**
 * Menandai `<html data-terhidrasi>` setelah React terpasang di halaman. Uji otomatis menunggu tanda ini sebelum
 * mengetik, karena ketikan sebelum hidrasi tampil di kolom tetapi tidak masuk ke state formulir.
 */
export function PenandaTerhidrasi() {
  React.useEffect(() => {
    document.documentElement.dataset.terhidrasi = "1";
  }, []);
  return null;
}
