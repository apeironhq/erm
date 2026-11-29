CREATE TABLE "profil_praktik" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "nama_dokter" TEXT NOT NULL,
    "str" TEXT,
    "sip" TEXT,
    "nama_praktik" TEXT NOT NULL,
    "alamat_praktik" TEXT NOT NULL,
    "telepon_praktik" TEXT,
    "logo" BYTEA,
    "logo_mime" TEXT,
    "zona_waktu" TEXT NOT NULL,
    "idle_menit" SMALLINT NOT NULL DEFAULT 10,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "profil_praktik_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "akun_dokter" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "recovery_hash" TEXT NOT NULL,
    "gagal_login" INTEGER NOT NULL DEFAULT 0,
    "terkunci_sampai" TIMESTAMPTZ(6),
    "password_diubah_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "akun_dokter_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "format_rm" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "prefix" TEXT NOT NULL DEFAULT '',
    "panjang_angka" SMALLINT NOT NULL DEFAULT 6,
    "nomor_berikutnya" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "format_rm_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sesi" (
    "id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "dibuat_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aktivitas_terakhir_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dikunci_at" TIMESTAMPTZ(6),
    "berakhir_at" TIMESTAMPTZ(6),
    "alasan_berakhir" TEXT,

    CONSTRAINT "sesi_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "kunci_backup" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "dek_dpapi" TEXT NOT NULL,
    "dek_terbungkus" TEXT NOT NULL,
    "kdf" JSONB NOT NULL,
    "dibuat_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "diubah_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kunci_backup_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "audit_log" (
    "seq" BIGSERIAL NOT NULL,
    "waktu" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aksi" TEXT NOT NULL,
    "entitas" TEXT,
    "entitas_id" TEXT,
    "ringkasan" JSONB NOT NULL DEFAULT '{}',
    "prev_hash" TEXT,
    "hash" TEXT NOT NULL,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("seq")
);

CREATE UNIQUE INDEX "akun_dokter_username_key" ON "akun_dokter"("username");

CREATE UNIQUE INDEX "sesi_token_hash_key" ON "sesi"("token_hash");

CREATE INDEX "sesi_berakhir_at_idx" ON "sesi"("berakhir_at");

CREATE INDEX "audit_log_aksi_idx" ON "audit_log"("aksi");

CREATE INDEX "audit_log_waktu_idx" ON "audit_log"("waktu");

ALTER TABLE "profil_praktik" ADD CONSTRAINT "profil_praktik_singleton" CHECK ("id" = 1);
ALTER TABLE "profil_praktik" ADD CONSTRAINT "profil_praktik_idle" CHECK ("idle_menit" BETWEEN 1 AND 120);
ALTER TABLE "profil_praktik" ADD CONSTRAINT "profil_praktik_zona" CHECK ("zona_waktu" IN ('Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'));
ALTER TABLE "akun_dokter" ADD CONSTRAINT "akun_dokter_singleton" CHECK ("id" = 1);
ALTER TABLE "format_rm" ADD CONSTRAINT "format_rm_singleton" CHECK ("id" = 1);
ALTER TABLE "format_rm" ADD CONSTRAINT "format_rm_valid" CHECK ("panjang_angka" BETWEEN 3 AND 10 AND "nomor_berikutnya" >= 1 AND "prefix" ~ '^[A-Z0-9./-]{0,10}$');
ALTER TABLE "kunci_backup" ADD CONSTRAINT "kunci_backup_singleton" CHECK ("id" = 1);

CREATE FUNCTION "audit_log_tolak_ubah"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log hanya dapat ditambah' USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "audit_log_tanpa_ubah" BEFORE UPDATE OR DELETE ON "audit_log" FOR EACH ROW EXECUTE FUNCTION "audit_log_tolak_ubah"();
CREATE TRIGGER "audit_log_tanpa_truncate" BEFORE TRUNCATE ON "audit_log" FOR EACH STATEMENT EXECUTE FUNCTION "audit_log_tolak_ubah"();

