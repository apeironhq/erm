import { db } from "@/server/db";
import { tambahCatatan } from "./actions";

export const dynamic = "force-dynamic";

const waktu = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Jakarta" });

export default async function Page() {
  const [catatan, total, info] = await Promise.all([
    db.spikeCatatan.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    db.spikeCatatan.count(),
    db.$queryRaw<{ version: string }[]>`SELECT current_setting('server_version') AS version`,
  ]);

  return (
    <main>
      <h1>Spike T0</h1>
      <p className="muted">Uji baca/tulis PostgreSQL lokal melalui Prisma. Halaman ini hanya untuk pengujian packaging.</p>
      <div className="meta">
        <span>PostgreSQL</span>
        <span>{info[0]?.version}</span>
        <span>Jumlah catatan</span>
        <span>{total}</span>
      </div>
      <form action={tambahCatatan}>
        <label htmlFor="isi">Isi catatan uji</label>
        <input id="isi" name="isi" placeholder="Tulis catatan uji" maxLength={500} required autoFocus />
        <button type="submit">Simpan</button>
      </form>
      {catatan.length === 0 ? (
        <p className="muted">Belum ada catatan uji.</p>
      ) : (
        <ul>
          {catatan.map((c) => (
            <li key={c.id}>
              <span>{c.isi}</span>
              <time dateTime={c.createdAt.toISOString()}>{waktu.format(c.createdAt)} WIB</time>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
