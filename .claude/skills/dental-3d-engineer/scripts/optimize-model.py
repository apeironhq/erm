import argparse
import json
import os
import sys

import bpy


def argumen():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser(prog="optimize-model.py")
    p.add_argument("masuk")
    p.add_argument("keluar")
    p.add_argument("--maks-segitiga", type=int, default=120000)
    p.add_argument("--rasio-min", type=float, default=0.25)
    p.add_argument("--gabung-jarak", type=float, default=1e-6)
    p.add_argument("--kompresi", choices=("tidak", "meshopt", "draco"), default="meshopt")
    return p.parse_args(argv)


def hitung_segitiga():
    dg = bpy.context.evaluated_depsgraph_get()
    total = 0
    for o in bpy.data.objects:
        if o.type == "MESH":
            m = o.evaluated_get(dg).to_mesh()
            total += sum(len(p.vertices) - 2 for p in m.polygons)
            o.evaluated_get(dg).to_mesh_clear()
    return total


def aktifkan(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def main():
    a = argumen()
    if not os.path.isfile(a.masuk):
        print(json.dumps({"ok": False, "galat": f"Berkas tidak ditemukan: {a.masuk}"}))
        sys.exit(1)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=a.masuk)
    sebelum = hitung_segitiga()
    mesh = [o for o in bpy.data.objects if o.type == "MESH"]

    for o in mesh:
        aktifkan(o)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.remove_doubles(threshold=a.gabung_jarak)
        bpy.ops.object.mode_set(mode="OBJECT")

    setelah_gabung = hitung_segitiga()
    rasio = 1.0
    if setelah_gabung > a.maks_segitiga:
        rasio = max(a.rasio_min, a.maks_segitiga / setelah_gabung)
        for o in mesh:
            aktifkan(o)
            mod = o.modifiers.new("optimasi_decimate", "DECIMATE")
            mod.decimate_type = "COLLAPSE"
            mod.ratio = rasio
            mod.use_collapse_triangulate = False
            bpy.ops.object.modifier_apply(modifier=mod.name)

    bpy.ops.outliner.orphans_purge(do_recursive=True)
    sesudah = hitung_segitiga()

    bpy.ops.object.select_all(action="SELECT")
    opsi = dict(
        filepath=a.keluar,
        export_format="GLB",
        export_extras=True,
        export_apply=True,
        export_yup=True,
    )
    if a.kompresi == "meshopt":
        opsi["export_meshopt_compression_enable"] = True
    elif a.kompresi == "draco":
        opsi["export_draco_mesh_compression_enable"] = True
        opsi["export_draco_mesh_compression_level"] = 6
    bpy.ops.export_scene.gltf(**opsi)

    hasil = {
        "ok": sesudah <= a.maks_segitiga,
        "masuk": os.path.abspath(a.masuk),
        "keluar": os.path.abspath(a.keluar),
        "segitiga_sebelum": sebelum,
        "segitiga_sesudah": sesudah,
        "rasio_decimate": round(rasio, 4),
        "kompresi": a.kompresi,
        "ukuran_sebelum_kb": round(os.path.getsize(a.masuk) / 1000, 1),
        "ukuran_sesudah_kb": round(os.path.getsize(a.keluar) / 1000, 1),
        "catatan": "Periksa siluet mahkota secara visual dan jalankan validate-model.py pada berkas keluaran.",
    }
    print("HASIL_OPTIMASI " + json.dumps(hasil, ensure_ascii=False, indent=2))
    sys.exit(0 if hasil["ok"] else 1)


main()
