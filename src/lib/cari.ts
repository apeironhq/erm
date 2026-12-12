/**
 * Menjadikan teks pencarian literal untuk LIKE/ILIKE PostgreSQL (termasuk `contains`/`startsWith` Prisma, yang tidak
 * meng-escape wildcard). Tanpa ini, "%" atau "_" yang diketik dokter cocok dengan semua baris.
 */
export function polaLiteral(q: string) {
  return q.replace(/[\\%_]/g, "\\$&");
}
