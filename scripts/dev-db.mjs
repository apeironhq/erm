import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { appendFile, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bin = path.join(root, "vendor", "pgsql", "bin");
const data = path.join(root, ".devdata", "pg");
const logFile = path.join(root, ".devdata", "pg.log");
const port = 54329;
const user = "brinadental";
const password = "brinadental-dev";
const exe = (n) => path.join(bin, `${n}.exe`);

if (!existsSync(exe("postgres"))) {
  console.error("vendor/pgsql belum ada. Jalankan: npm run pg:fetch");
  process.exit(1);
}

const command = process.argv[2] ?? "start";

if (command === "stop") {
  spawnSync(exe("pg_ctl"), ["stop", "-D", data, "-m", "fast", "-w"], { stdio: "ignore" });
  console.log("Database dev dihentikan");
  process.exit(0);
}

if (!existsSync(path.join(data, "PG_VERSION"))) {
  await mkdir(path.dirname(data), { recursive: true });
  const pw = path.join(root, ".devdata", "pw.tmp");
  await writeFile(pw, password);
  try {
    execFileSync(
      exe("initdb"),
      ["-D", data, "-U", user, "--auth=scram-sha-256", `--pwfile=${pw}`, "--encoding=UTF8", "--no-locale"],
      {
        stdio: "inherit",
      },
    );
  } finally {
    await rm(pw, { force: true });
  }
  await writeFile(path.join(data, "pg_hba.conf"), "host all all 127.0.0.1/32 scram-sha-256\n");
  await appendFile(
    path.join(data, "postgresql.conf"),
    "\nlisten_addresses = '127.0.0.1'\nunix_socket_directories = ''\ntimezone = 'UTC'\n",
  );
}

const status = spawnSync(exe("pg_ctl"), ["status", "-D", data], { stdio: "ignore" });
if (status.status !== 0) {
  const res = spawnSync(exe("pg_ctl"), ["start", "-D", data, "-l", logFile, "-w", "-o", `-p ${port}`], {
    stdio: "ignore",
  });
  if (res.status !== 0) {
    console.error(`Gagal menjalankan database dev, lihat ${logFile}`);
    process.exit(1);
  }
}

const env = { ...process.env, PGPASSWORD: password };
const exists = execFileSync(
  exe("psql"),
  [
    "-h",
    "127.0.0.1",
    "-p",
    String(port),
    "-U",
    user,
    "-d",
    "postgres",
    "-tAc",
    "SELECT 1 FROM pg_database WHERE datname='brinadental'",
  ],
  { env },
)
  .toString()
  .trim();
if (exists !== "1") {
  execFileSync(
    exe("psql"),
    ["-h", "127.0.0.1", "-p", String(port), "-U", user, "-d", "postgres", "-c", "CREATE DATABASE brinadental"],
    {
      env,
      stdio: "inherit",
    },
  );
}

await writeFile(
  path.join(root, ".env"),
  `DATABASE_URL="postgresql://${user}:${password}@127.0.0.1:${port}/brinadental"\n`,
);
console.log(`Database dev berjalan di 127.0.0.1:${port} (DATABASE_URL ditulis ke .env)`);
