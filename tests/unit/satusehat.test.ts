import { describe, expect, it } from "vitest";
import {
  BATAS_PERCOBAAN,
  jedaUlang,
  petaCondition,
  petaEncounter,
  petaProcedure,
  ringkasStatus,
  type DataKunjungan,
} from "@/lib/satusehat";

const d: DataKunjungan = {
  pemeriksaanId: "0193a000-0000-7000-8000-000000000001",
  organizationId: "ORG-UJI",
  lokasiId: "LOK-UJI",
  mulai: new Date("2026-11-30T02:15:30.123Z"),
  selesai: new Date("2026-11-30T03:00:00.000Z"),
  pasien: { ihs: "P-UJI", nama: "Pasien Uji" },
  dokter: { ihs: "PR-UJI", nama: "drg. Uji" },
};

describe("pemetaan FHIR", () => {
  it("Encounter awal berstatus in-progress tanpa id, diagnosis, dan akhir periode", () => {
    const e = petaEncounter(d, { status: "in-progress", diagnosis: [] });
    expect(e).not.toHaveProperty("id");
    expect(e).not.toHaveProperty("diagnosis");
    expect(e.period).toEqual({ start: "2026-11-30T02:15:30+00:00" });
    expect(e.statusHistory.map((s) => s.status)).toEqual(["arrived", "in-progress"]);
    expect(e.identifier).toEqual([{ system: "http://sys-ids.kemkes.go.id/encounter/ORG-UJI", value: d.pemeriksaanId }]);
    expect(e.class).toEqual({
      system: "http://terminology.hl7.org/CodeSystem/v3-ActCode",
      code: "AMB",
      display: "ambulatory",
    });
    expect(e.location).toEqual([{ location: { reference: "Location/LOK-UJI" } }]);
  });

  it("Encounter selesai membawa id, tiga status, dan diagnosis berperingkat", () => {
    const e = petaEncounter(d, {
      id: "enc-1",
      status: "finished",
      diagnosis: [
        { conditionId: "c-1", nama: "A" },
        { conditionId: "c-2", nama: "B" },
      ],
    });
    expect(e.id).toBe("enc-1");
    expect(e.statusHistory).toEqual([
      { status: "arrived", period: { start: "2026-11-30T02:15:30+00:00", end: "2026-11-30T02:15:30+00:00" } },
      { status: "in-progress", period: { start: "2026-11-30T02:15:30+00:00", end: "2026-11-30T03:00:00+00:00" } },
      { status: "finished", period: { start: "2026-11-30T03:00:00+00:00", end: "2026-11-30T03:00:00+00:00" } },
    ]);
    expect(e.diagnosis?.map((x) => [x.condition.reference, x.rank])).toEqual([
      ["Condition/c-1", 1],
      ["Condition/c-2", 2],
    ]);
  });

  it("Condition dan Procedure merujuk pasien, kunjungan, dan sistem kode", () => {
    const c = petaCondition(d, { identifier: "x", encounterId: "enc-1", kode: "K", nama: "N" });
    expect(c.code.coding[0].system).toBe("http://hl7.org/fhir/sid/icd-10");
    expect(c.category[0].coding[0].code).toBe("encounter-diagnosis");
    expect(c.encounter.reference).toBe("Encounter/enc-1");
    expect(c.subject.reference).toBe("Patient/P-UJI");
    const p = petaProcedure(d, { id: "p-1", identifier: "y", encounterId: "enc-1", kode: "T", nama: "Tindakan" });
    expect(p.id).toBe("p-1");
    expect(p.code).toEqual({ coding: [{ system: "http://hl7.org/fhir/sid/icd-9-cm", code: "T" }], text: "Tindakan" });
    expect(p.performer[0].actor.reference).toBe("Practitioner/PR-UJI");
  });
});

describe("status dan jeda", () => {
  it("status ringkas mendahulukan masalah dan membedakan belum dikonfigurasi", () => {
    expect(ringkasStatus(false, [])).toBe("BELUM_DIKONFIGURASI");
    expect(ringkasStatus(true, [])).toBe("TIDAK_ADA");
    expect(ringkasStatus(false, ["MENUNGGU"])).toBe("BELUM_DIKONFIGURASI");
    expect(ringkasStatus(true, ["MENUNGGU", "TERKIRIM"])).toBe("MENUNGGU");
    expect(ringkasStatus(true, ["TERKIRIM", "GAGAL", "MENUNGGU"])).toBe("GAGAL");
    expect(ringkasStatus(true, ["GAGAL", "PERLU_TINJAUAN"])).toBe("PERLU_TINJAUAN");
    expect(ringkasStatus(true, ["TERKIRIM"])).toBe("BERHASIL");
  });

  it("jeda bertambah dua kali lipat dan dibatasi enam jam", () => {
    expect(jedaUlang(1)).toBe(30_000);
    expect(jedaUlang(2)).toBe(60_000);
    expect(jedaUlang(BATAS_PERCOBAAN)).toBe(30_000 * 2 ** (BATAS_PERCOBAAN - 1));
    expect(jedaUlang(30)).toBe(6 * 60 * 60_000);
  });
});
