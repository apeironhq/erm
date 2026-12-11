import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { closeSync, existsSync, openSync, readdirSync, readFileSync } from "node:fs";
import { appendFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Client } from "pg";
import { freePort, sleep } from "./net";
import { putarLog } from "./putar-log";

export const DB_USER = "brinadental";
const MAKS_PERCOBAAN_START = 3;

function prosesHidup(pid: number) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

type Options = {
  binDir: string;
  dataDir: string;
  logFile: string;
  password: string;
  log: (message: string) => void;
};

export class PostgresError extends Error {
  constructor(
    public code: "BIN_MISSING" | "DATA_DIR_INVALID" | "INIT_FAILED" | "START_FAILED" | "NOT_READY",
    message: string,
  ) {
    super(message);
  }
}

export class PostgresService {
  port = 0;

  constructor(private opts: Options) {}

  private exe(name: string) {
    return path.join(this.opts.binDir, `${name}.exe`);
  }

  private run(name: string, args: string[]): Promise<{ code: number; output: string }> {
    return new Promise((resolve) => {
      execFile(this.exe(name), args, { windowsHide: true, timeout: 120_000 }, (err, stdout, stderr) => {
        const code = err ? (typeof err.code === "number" ? err.code : 1) : 0;
        resolve({ code, output: `${stdout}${stderr}`.trim() });
      });
    });
  }

  private detached(name: string, args: string[]): Promise<number> {
    return new Promise((resolve) => {
      const child = spawn(this.exe(name), args, { windowsHide: true, stdio: "ignore" });
      child.on("error", () => resolve(1));
      child.on("exit", (code) => resolve(code ?? 1));
    });
  }

  get initialized() {
    return existsSync(path.join(this.opts.dataDir, "PG_VERSION"));
  }

  private async init() {
    const { dataDir } = this.opts;
    if (existsSync(dataDir) && readdirSync(dataDir).length > 0) {
      throw new PostgresError(
        "DATA_DIR_INVALID",
        "Folder data berisi file tetapi bukan database BrinaDental yang valid",
      );
    }
    await mkdir(path.dirname(dataDir), { recursive: true });
    const pwFile = path.join(os.tmpdir(), `bd-${randomBytes(8).toString("hex")}`);
    await writeFile(pwFile, this.opts.password, { mode: 0o600 });
    try {
      const res = await this.run("initdb", [
        "-D",
        dataDir,
        "-U",
        DB_USER,
        "--auth=scram-sha-256",
        `--pwfile=${pwFile}`,
        "--encoding=UTF8",
        "--no-locale",
      ]);
      if (res.code !== 0) throw new PostgresError("INIT_FAILED", `initdb gagal: ${res.output.slice(-500)}`);
    } finally {
      await rm(pwFile, { force: true });
    }
    await writeFile(path.join(dataDir, "pg_hba.conf"), "host all all 127.0.0.1/32 scram-sha-256\n");
    await writeFile(
      path.join(dataDir, "brinadental.conf"),
      [
        "listen_addresses = '127.0.0.1'",
        "unix_socket_directories = ''",
        "max_connections = 20",
        "shared_buffers = 128MB",
        "password_encryption = 'scram-sha-256'",
        "timezone = 'UTC'",
        "log_timezone = 'UTC'",
        "",
      ].join("\n"),
    );
    await appendFile(path.join(dataDir, "postgresql.conf"), "\ninclude_if_exists = 'brinadental.conf'\n");
    this.opts.log("cluster baru dibuat");
  }

  private async isRunning() {
    const res = await this.run("pg_ctl", ["status", "-D", this.opts.dataDir]);
    return res.code === 0;
  }

  private async waitReady(timeoutMs: number) {
    const until = Date.now() + timeoutMs;
    while (Date.now() < until) {
      const res = await this.run("pg_isready", ["-h", "127.0.0.1", "-p", String(this.port), "-t", "2"]);
      if (res.code === 0) return;
      await sleep(300);
    }
    throw new PostgresError("NOT_READY", "PostgreSQL tidak merespons dalam batas waktu");
  }

  async start() {
    if (!existsSync(this.exe("postgres")))
      throw new PostgresError("BIN_MISSING", "Komponen PostgreSQL tidak ditemukan");
    if (!this.initialized) await this.init();
    if (await this.isRunning()) {
      this.opts.log("instance lama masih berjalan, dihentikan dulu");
      await this.stop();
    }
    await this.tungguMati(20_000);
    await mkdir(path.dirname(this.opts.logFile), { recursive: true });
    let terakhir = "";
    for (let percobaan = 1; percobaan <= MAKS_PERCOBAAN_START; percobaan++) {
      const hasil = await this.startSekali();
      if (hasil.code === 0) {
        await this.waitReady(30_000);
        this.opts.log(`berjalan di 127.0.0.1:${this.port}${percobaan > 1 ? ` (setelah ${percobaan} percobaan)` : ""}`);
        return this.port;
      }
      terakhir = hasil.output;
      this.opts.log(`pg_ctl start gagal (percobaan ${percobaan}, kode ${hasil.code}): ${hasil.output}`);
      // Penyebab umum yang sementara: port direbut proses lain, atau instance lama belum selesai mati.
      await this.tungguMati(10_000);
      await sleep(1000 * percobaan);
    }
    throw new PostgresError(
      "START_FAILED",
      `pg_ctl start gagal setelah ${MAKS_PERCOBAAN_START} percobaan: ${terakhir.slice(-600)}`,
    );
  }

  /** Satu kali pg_ctl start di port baru. Keluaran pg_ctl ditulis ke berkas agar penyebab gagal tercatat. */
  private async startSekali(port?: number): Promise<{ code: number; output: string }> {
    // Pemulihan memakai port yang sama agar koneksi aplikasi yang sudah terbuka tersambung kembali.
    this.port = port ?? (await freePort());
    // Server belum berjalan, jadi berkas log PostgreSQL belum dipegang dan aman diputar.
    putarLog(this.opts.logFile);
    const keluaran = path.join(path.dirname(this.opts.logFile), "pg_ctl-start.log");
    const fd = openSync(keluaran, "w");
    try {
      const code = await new Promise<number>((resolve) => {
        const child = spawn(
          this.exe("pg_ctl"),
          ["start", "-D", this.opts.dataDir, "-l", this.opts.logFile, "-w", "-t", "60", "-o", `-p ${this.port}`],
          { windowsHide: true, stdio: ["ignore", fd, fd] },
        );
        child.on("error", () => resolve(1));
        child.on("exit", (c) => resolve(c ?? 1));
      });
      const output = (await readFile(keluaran, "utf8").catch(() => "")).replace(/\s+/g, " ").trim();
      return { code, output };
    } finally {
      closeSync(fd);
    }
  }

  /** Proses postmaster masih hidup menurut postmaster.pid, walaupun mungkin sedang lambat merespons. */
  prosesBerjalan() {
    const pidFile = path.join(this.opts.dataDir, "postmaster.pid");
    try {
      return prosesHidup(Number(readFileSync(pidFile, "utf8").split(/\r?\n/)[0]));
    } catch {
      return false;
    }
  }

  /** Menunggu proses postmaster lama benar-benar selesai (berkas postmaster.pid hilang atau PID-nya sudah mati). */
  private async tungguMati(timeoutMs: number): Promise<boolean> {
    const pidFile = path.join(this.opts.dataDir, "postmaster.pid");
    const until = Date.now() + timeoutMs;
    while (Date.now() < until) {
      if (!existsSync(pidFile)) return true;
      const pid = Number((await readFile(pidFile, "utf8").catch(() => "")).split(/\r?\n/)[0]);
      if (!prosesHidup(pid)) return true;
      await sleep(300);
    }
    this.opts.log("postmaster lama belum selesai mati setelah batas waktu");
    return false;
  }

  async stop() {
    if (!this.initialized) return;
    let code = await this.detached("pg_ctl", ["stop", "-D", this.opts.dataDir, "-m", "fast", "-w", "-t", "30"]);
    if (code !== 0) {
      // Shutdown cepat tidak selesai (misalnya ada transaksi panjang): paksa berhenti tanpa menunggu checkpoint.
      this.opts.log(`stop cepat gagal (kode ${code}), mencoba mode immediate`);
      code = await this.detached("pg_ctl", ["stop", "-D", this.opts.dataDir, "-m", "immediate", "-w", "-t", "15"]);
    }
    await this.tungguMati(10_000);
    this.opts.log(`dihentikan (kode ${code})`);
  }

  /** Ringkasan keadaan untuk log saat database tidak merespons: status pg_ctl dan baris terakhir log PostgreSQL. */
  async diagnosis() {
    const st = await this.run("pg_ctl", ["status", "-D", this.opts.dataDir]);
    let ekor = "";
    try {
      const isi = await readFile(this.opts.logFile, "utf8");
      ekor = isi.split(/\r?\n/).filter(Boolean).slice(-8).join(" | ");
    } catch {
      ekor = "(log PostgreSQL tidak terbaca)";
    }
    return `pg_ctl status kode ${st.code}: ${st.output.replace(/\s+/g, " ").slice(0, 200)} — log: ${ekor.slice(0, 1200)}`;
  }

  /**
   * Menyalakan ulang PostgreSQL di port yang sama agar koneksi aplikasi yang sedang berjalan tersambung kembali
   * tanpa memuat ulang halaman. Instance yang masih hidup tetapi tidak merespons dihentikan dulu.
   */
  async pulihkan() {
    if (!this.port) return false;
    if (await this.isRunning()) await this.stop();
    const hasil = await this.startSekali(this.port);
    if (hasil.code !== 0) {
      this.opts.log(`pemulihan: pg_ctl start kode ${hasil.code}: ${hasil.output}`);
      return false;
    }
    try {
      await this.waitReady(30_000);
    } catch {
      return false;
    }
    this.opts.log(`dipulihkan di 127.0.0.1:${this.port}`);
    return true;
  }

  url(database: string) {
    return `postgresql://${DB_USER}:${encodeURIComponent(this.opts.password)}@127.0.0.1:${this.port}/${database}`;
  }

  async ensureDatabase(name: string) {
    const client = new Client({ connectionString: this.url("postgres") });
    await client.connect();
    try {
      const res = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
      if (res.rowCount === 0) {
        await client.query(`CREATE DATABASE "${name}" TEMPLATE template0 ENCODING 'UTF8'`);
        this.opts.log(`database ${name} dibuat`);
      }
    } finally {
      await client.end();
    }
  }
}
