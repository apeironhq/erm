import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
masukan = os.path.abspath(argv[0] if argv else "public/model/gigi-lengkap.glb")
folder = os.path.abspath(argv[1] if len(argv) > 1 else "public/ilustrasi")

SUDUT = {
    "depan": ((0, 0.08, 1), "keduanya"),
    "serong": ((0.72, 0.22, 0.66), "keduanya"),
    "samping": ((1, 0.06, 0.02), "keduanya"),
    "oklusal": ((0, 1, 0.12), "bawah"),
}

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=masukan)
objek = [o for o in sc.objects if o.type == "MESH"]
nama_warna = next((o.data.color_attributes[0].name for o in objek if o.data.color_attributes), "Col")

enamel = bpy.data.materials.new("enamel")
enamel.use_nodes = True
b = next(n for n in enamel.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
vc = enamel.node_tree.nodes.new("ShaderNodeVertexColor")
vc.layer_name = nama_warna
enamel.node_tree.links.new(vc.outputs["Color"], b.inputs["Base Color"])
b.inputs["Roughness"].default_value = 0.3
gusi = bpy.data.materials.new("gusi")
gusi.use_nodes = True
g = next(n for n in gusi.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
vg = gusi.node_tree.nodes.new("ShaderNodeVertexColor")
vg.layer_name = nama_warna
gusi.node_tree.links.new(vg.outputs["Color"], g.inputs["Base Color"])
g.inputs["Roughness"].default_value = 0.42

for o in objek:
    o.data.materials.clear()
    o.data.materials.append(gusi if o.name.startswith("gusi") else enamel)

bpy.context.view_layer.update()
titik = [o.matrix_world @ Vector(c) for o in objek for c in o.bound_box]
mn = Vector((min(p.x for p in titik), min(p.y for p in titik), min(p.z for p in titik)))
mx = Vector((max(p.x for p in titik), max(p.y for p in titik), max(p.z for p in titik)))
pusat = (mn + mx) / 2
skala = 2.1 / max(mx - mn)

cam_data = bpy.data.cameras.new("kamera")
cam_data.angle = math.radians(30)
cam = bpy.data.objects.new("kamera", cam_data)
sc.collection.objects.link(cam)
sc.camera = cam


def lampu(nama, energi, ukuran, lokasi):
    d = bpy.data.lights.new(nama, "AREA")
    d.energy = energi
    d.size = ukuran
    o = bpy.data.objects.new(nama, d)
    o.location = lokasi
    o.rotation_euler = (pusat - Vector(lokasi)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(o)
    return o


jarak = 5.4 / skala
dunia = bpy.data.worlds.new("dunia")
dunia.use_nodes = True
dunia.node_tree.nodes["Background"].inputs["Color"].default_value = (0.85, 0.9, 0.9, 1)
dunia.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.9
sc.world = dunia

sc.render.engine = "CYCLES"
sc.cycles.samples = 48
sc.cycles.use_denoising = True
sc.render.film_transparent = True
sc.render.resolution_x = 360
sc.render.resolution_y = 240
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGBA"
sc.view_settings.view_transform = "AgX"
sc.view_settings.exposure = 0.1

for nama, ((x, y, z), rahang) in SUDUT.items():
    for o in objek:
        atas = o.name == "gusi_atas" or (o.name.startswith("gigi_") and o.name[5] in "12")
        bawah = o.name == "gusi_bawah" or (o.name.startswith("gigi_") and o.name[5] in "34")
        o.hide_render = (rahang == "bawah" and atas) or (rahang == "atas" and bawah)
    arah = Vector((x, -z, y)).normalized()
    cam.location = pusat + arah * jarak
    cam.rotation_euler = (pusat - cam.location).to_track_quat("-Z", "Y").to_euler()
    for l in [o for o in sc.objects if o.type == "LIGHT"]:
        bpy.data.objects.remove(l)
    lampu("kunci", 600 / skala**2, 3 / skala, pusat + (arah * 3 + Vector((-1.5, 0, 2))) / skala)
    lampu("isi", 250 / skala**2, 4 / skala, pusat + (arah * 3 + Vector((2, 0, 0))) / skala)
    sc.render.filepath = os.path.join(folder, f"sudut-{nama}.png")
    bpy.ops.render.render(write_still=True)
    print("SUDUT", nama)
