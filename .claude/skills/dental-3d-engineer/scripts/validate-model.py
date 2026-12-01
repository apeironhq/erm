import argparse
import json
import os
import re
import sys

import bmesh
import bpy

POLA_GIGI = re.compile(r"^gigi_(\d{2})(?:__(M|D|O_I|B_L|L_P))?$")
POLA_GUSI = re.compile(r"^gusi_(atas|bawah)$")
POLA_HIAS = re.compile(r"^hias_")
PERMANEN = {q * 10 + p for q in (1, 2, 3, 4) for p in range(1, 9)}
SULUNG = {q * 10 + p for q in (5, 6, 7, 8) for p in range(1, 6)}
GIGI_DENTISI = {
    "PERMANEN": PERMANEN,
    "SULUNG": SULUNG,
    "CAMPURAN": PERMANEN | SULUNG,
    "SEMUA": PERMANEN | SULUNG,
}
KATA_TERLARANG_LISENSI = ("NC", "NONCOMMERCIAL", "NON-COMMERCIAL", "EDITORIAL")


def argumen():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser(prog="validate-model.py")
    p.add_argument("berkas")
    p.add_argument("--dentisi", choices=sorted(GIGI_DENTISI), default="SEMUA")
    p.add_argument("--maks-segitiga", type=int, default=180000)
    p.add_argument("--maks-mb", type=float, default=4.0)
    p.add_argument("--maks-tekstur", type=int, default=2048)
    p.add_argument("--laporan")
    return p.parse_args(argv)


def nama_dasar(nama):
    return re.sub(r"\.\d{3}$", "", nama)


def metadata(objek):
    sumber = {}
    for wadah in [bpy.context.scene, *objek]:
        for k in ("sumber", "lisensi", "atribusi", "dibuat", "generik", "divalidasi_dokter"):
            if k in wadah.keys() and k not in sumber:
                v = wadah[k]
                sumber[k] = v if isinstance(v, (str, int, float, bool)) else str(v)
    return sumber


def periksa_geometri(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    segitiga = sum(len(f.verts) - 2 for f in bm.faces)
    non_manifold = sum(1 for e in bm.edges if not e.is_manifold and not e.is_boundary)
    batas = sum(1 for e in bm.edges if e.is_boundary)
    lepas = sum(1 for v in bm.verts if not v.link_edges)
    bm.free()
    return segitiga, non_manifold, batas, lepas


def main():
    a = argumen()
    galat, peringatan = [], []
    if not os.path.isfile(a.berkas):
        print(json.dumps({"ok": False, "galat": [f"Berkas tidak ditemukan: {a.berkas}"]}))
        sys.exit(1)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=a.berkas)
    objek = list(bpy.data.objects)
    mesh = [o for o in objek if o.type == "MESH"]
    ukuran_mb = os.path.getsize(a.berkas) / 1_000_000

    gigi, permukaan, gusi, tidak_dikenal, duplikat = {}, {}, [], [], []
    total_segitiga = 0
    for o in mesh:
        nama = nama_dasar(o.name)
        if nama != o.name:
            duplikat.append(o.name)
        segitiga, non_manifold, batas, lepas = periksa_geometri(o)
        total_segitiga += segitiga
        m = POLA_GIGI.match(nama)
        if m:
            fdi = int(m.group(1))
            if m.group(2):
                permukaan.setdefault(fdi, []).append(m.group(2))
            elif fdi in gigi:
                duplikat.append(o.name)
            else:
                gigi[fdi] = {"segitiga": segitiga, "non_manifold": non_manifold, "tepi_terbuka": batas}
            if fdi not in GIGI_DENTISI["SEMUA"]:
                galat.append(f"{o.name}: {fdi} bukan nomor FDI yang sah")
            if non_manifold:
                galat.append(f"{o.name}: {non_manifold} tepi non-manifold")
            if batas and not m.group(2) and fdi not in permukaan:
                peringatan.append(f"{o.name}: {batas} tepi terbuka (mesh gigi utuh sebaiknya tertutup)")
            if lepas:
                peringatan.append(f"{o.name}: {lepas} vertex lepas")
        elif POLA_GUSI.match(nama):
            gusi.append(nama)
        elif not POLA_HIAS.match(nama):
            tidak_dikenal.append(o.name)
        skala = o.matrix_world.to_scale()
        if any(abs(s - 1.0) > 1e-3 for s in skala):
            peringatan.append(f"{o.name}: skala belum di-apply ({skala.x:.3f}, {skala.y:.3f}, {skala.z:.3f})")

    for nama in duplikat:
        galat.append(f"{nama}: nama ganda untuk gigi/objek yang sama")
    for nama in tidak_dikenal:
        peringatan.append(f"{nama}: nama tidak mengikuti konvensi gigi_<FDI>, gusi_atas/bawah, atau hias_")
    if not gigi:
        galat.append("Tidak ada mesh gigi bernama gigi_<FDI>")
    target = GIGI_DENTISI[a.dentisi]
    kurang = sorted(target - set(gigi))
    lebih = sorted(set(gigi) - target)
    if kurang and a.dentisi != "SEMUA":
        peringatan.append(f"Gigi untuk dentisi {a.dentisi} tidak ada di aset: {kurang}")
    if lebih and a.dentisi != "SEMUA":
        peringatan.append(f"Gigi di luar dentisi {a.dentisi}: {lebih}")
    for fdi in permukaan:
        if fdi not in gigi:
            peringatan.append(f"Permukaan gigi {fdi} ada tanpa mesh induk gigi_{fdi}")

    meta = metadata(objek)
    for wajib in ("sumber", "lisensi"):
        if not str(meta.get(wajib, "")).strip():
            galat.append(f"Metadata '{wajib}' tidak ada (isi glTF extras pada scene atau objek)")
    lisensi = str(meta.get("lisensi", "")).upper()
    if any(k in lisensi for k in KATA_TERLARANG_LISENSI):
        galat.append(f"Lisensi '{meta.get('lisensi')}' tidak boleh dipakai di aplikasi komersial")
    if meta.get("divalidasi_dokter") is not True:
        peringatan.append("Aset belum ditandai divalidasi dokter gigi")

    if total_segitiga > a.maks_segitiga:
        galat.append(f"Segitiga {total_segitiga} melebihi anggaran {a.maks_segitiga}")
    if ukuran_mb > a.maks_mb:
        galat.append(f"Ukuran {ukuran_mb:.2f} MB melebihi anggaran {a.maks_mb} MB")
    tekstur = [{"nama": i.name, "ukuran": list(i.size)} for i in bpy.data.images if i.size[0]]
    for t in tekstur:
        if max(t["ukuran"]) > a.maks_tekstur:
            peringatan.append(f"Tekstur {t['nama']} {t['ukuran']} melebihi {a.maks_tekstur}px")

    hasil = {
        "ok": not galat,
        "berkas": os.path.abspath(a.berkas),
        "ukuran_mb": round(ukuran_mb, 3),
        "segitiga": total_segitiga,
        "gigi": sorted(gigi),
        "permukaan": {str(k): sorted(v) for k, v in sorted(permukaan.items())},
        "gusi": sorted(gusi),
        "material": len(bpy.data.materials),
        "tekstur": tekstur,
        "metadata": meta,
        "galat": galat,
        "peringatan": peringatan,
    }
    teks = json.dumps(hasil, ensure_ascii=False, indent=2)
    print("HASIL_VALIDASI " + teks)
    if a.laporan:
        with open(a.laporan, "w", encoding="utf-8") as f:
            f.write(teks)
    sys.exit(0 if hasil["ok"] else 1)


main()
