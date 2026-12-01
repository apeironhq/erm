import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
folder = os.path.abspath(argv[0] if argv else "public/ilustrasi")
sampel = int(argv[1]) if len(argv) > 1 else 96

sumber = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "gigi-lengkap.py"), encoding="utf-8").read()
sumber = sumber[: sumber.index("def lengkung(")]
sumber = sumber.replace('keluar_glb = argv[0] if argv else "gigi-lengkap.glb"', 'keluar_glb = ""')
ruang = {"__name__": "jenis"}
exec(sumber, ruang)
sc = bpy.context.scene

JENIS = {
    "insisivus": ("insisif", 8.6, 7.0, 10.6, [(0.0, 0.0, 14.0, 0.6)]),
    "kaninus": ("kaninus", 7.8, 8.2, 10.4, [(0.0, 0.0, 17.0, 0.62)]),
    "premolar": ("premolar", 7.2, 9.0, 8.4, [(0.0, 0.0, 14.0, 0.62)]),
    "molar": ("molar_bawah", 11.0, 10.4, 7.6, [(-0.2, 0.0, 13.5, 0.4), (0.2, 0.0, 13.0, 0.4)]),
}


def akar(bm, warna, x0, w, t, h, panjang, lebar_rel, lengkung):
    cincin = []
    n = 24
    z0 = -0.3 * h
    for i in range(12):
        f = i / 11
        z = z0 - panjang * f
        k = (1 - 0.85 * f**1.6) * lebar_rel
        cx = x0 * w * min(1.0, f * 3) + lengkung * f * f * w
        ring = []
        for j in range(n):
            a = 2 * math.pi * j / n
            v = bm.verts.new((cx + math.cos(a) * w * 0.5 * k, math.sin(a) * t * 0.5 * k, z))
            ring.append(v)
        cincin.append(ring)
    for a_, b_ in zip(cincin, cincin[1:]):
        for j in range(n):
            bm.faces.new((a_[j], a_[(j + 1) % n], b_[(j + 1) % n], b_[j]))
    ujung = bm.verts.new((sum(v.co.x for v in cincin[-1]) / n, 0, z0 - panjang - 0.5))
    for j in range(n):
        bm.faces.new((cincin[-1][(j + 1) % n], cincin[-1][j], ujung))


cam = bpy.data.objects.new("kamera", bpy.data.cameras.new("kamera"))
cam.data.lens = 85
sc.collection.objects.link(cam)
sc.camera = cam


def lampu(nama, energi, uk, lokasi):
    d = bpy.data.lights.new(nama, "AREA")
    d.energy = energi
    d.size = uk
    o = bpy.data.objects.new(nama, d)
    o.location = lokasi
    o.rotation_euler = (Vector((0, 0, 0)) - Vector(lokasi)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(o)


lampu("kunci", 9000, 25, (-40, -45, 50))
lampu("isi", 3500, 35, (45, -35, 5))
lampu("tepi", 6500, 20, (15, 45, 35))
dunia = bpy.data.worlds.new("dunia")
dunia.use_nodes = True
dunia.node_tree.nodes["Background"].inputs["Color"].default_value = (0.9, 0.93, 0.94, 1)
dunia.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.5
sc.world = dunia

enamel = bpy.data.materials.new("enamel")
enamel.use_nodes = True
be = next(n for n in enamel.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
vc = enamel.node_tree.nodes.new("ShaderNodeVertexColor")
vc.layer_name = "Col"
enamel.node_tree.links.new(vc.outputs["Color"], be.inputs["Base Color"])
be.inputs["Roughness"].default_value = 0.2
be.inputs["Coat Weight"].default_value = 0.6
be.inputs["Coat Roughness"].default_value = 0.08
sementum = bpy.data.materials.new("sementum")
sementum.use_nodes = True
bs = next(n for n in sementum.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
bs.inputs["Base Color"].default_value = (0.9, 0.82, 0.66, 1)
bs.inputs["Roughness"].default_value = 0.5

sc.render.engine = "CYCLES"
sc.cycles.samples = sampel
sc.cycles.use_denoising = True
sc.render.film_transparent = True
sc.render.resolution_x = 360
sc.render.resolution_y = 480
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGBA"
sc.view_settings.view_transform = "AgX"
sc.view_settings.exposure = 0.55

for nama, (jenis, w, t, h, daftar_akar) in JENIS.items():
    for o in [o for o in sc.objects if o.type == "MESH"]:
        bpy.data.objects.remove(o)
    bm = ruang["buat_mahkota"](jenis, w, t, h)
    mahkota = ruang["jadi_objek"]("mahkota_" + nama, bm, 2, 20000, lambda co, h=h, w=w: ruang["warna_gigi"](co.z, h, co.x, w))
    mahkota.data.materials.append(enamel)
    bm2 = bmesh.new()
    for x0, _, panjang, lebar in daftar_akar:
        akar(bm2, None, x0, w, t, h, panjang, lebar, 0.1 if x0 >= 0 else -0.1)
    me = bpy.data.meshes.new("akar_" + nama)
    bm2.to_mesh(me)
    bm2.free()
    ob = bpy.data.objects.new("akar_" + nama, me)
    sc.collection.objects.link(ob)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    sub = ob.modifiers.new("sub", "SUBSURF")
    sub.levels = 2
    bpy.ops.object.modifier_apply(modifier=sub.name)
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(sementum)
    for o in (mahkota, ob):
        o.rotation_euler = (0, 0, math.radians(18))
    bpy.context.view_layer.update()
    titik = [o.matrix_world @ Vector(c) for o in (mahkota, ob) for c in o.bound_box]
    mn = Vector((min(p.x for p in titik), min(p.y for p in titik), min(p.z for p in titik)))
    mx = Vector((max(p.x for p in titik), max(p.y for p in titik), max(p.z for p in titik)))
    pusat = (mn + mx) / 2
    tinggi = mx.z - mn.z
    arah = Vector((0.18, -1, 0.32)).normalized()
    cam.location = pusat + arah * tinggi * 3.2
    cam.rotation_euler = (pusat - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = os.path.join(folder, f"jenis-{nama}.png")
    bpy.ops.render.render(write_still=True)
    print("JENIS", nama)
