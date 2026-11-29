-- CreateTable
CREATE TABLE "spike_catatan" (
    "id" UUID NOT NULL,
    "isi" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "spike_catatan_pkey" PRIMARY KEY ("id")
);
