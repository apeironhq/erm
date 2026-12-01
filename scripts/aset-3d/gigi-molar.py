import math
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
keluar = argv[0] if argv else "gigi-molar.png"
ukuran = int(argv[1]) if len(argv) > 1 else 1200
sampel = int(argv[2]) if len(argv) > 2 else 160

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

mb = bpy.data.metaballs.new("molar")
mb.resolution = 0.12
mb.render_resolution = 0.12
mb.threshold = 0.6
obj = bpy.data.objects.new("molar_meta", mb)
sc.collection.objects.link(obj)


def elips(pos, ukuran_xyz, kekuatan=1.0, radius=2.0):
    e = mb.elements.new(type="ELLIPSOID")
    e.co = pos
    e.size_x, e.size_y, e.size_z = ukuran_xyz
    e.radius = radius
    e.stiffness = kekuatan
    return e


def bola(pos, radius, kekuatan=1.0):
    e = mb.elements.new(type="BALL")
    e.co = pos
    e.radius = radius
    e.stiffness = kekuatan
    return e


elips((0, 0, 3.7), (4.9, 4.2, 2.5), 2.4, 2.0)
elips((0, 0, 1.1), (4.65, 4.05, 2.0), 1.9, 2.0)
elips((0, 0, -1.5), (4.0, 3.45, 1.8), 1.5, 1.8)
for x, y, z in ((-3.2, -2.2, 5.75), (0.1, -2.5, 5.8), (3.3, -1.8, 5.55), (-2.3, 2.3, 6.05), (2.4, 2.2, 6.0)):
    elips((x, y, z), (2.0, 1.9, 1.35), 1.55, 1.7)
for pos, uk in (((0, 0.1, 7.15), (3.7, 0.5, 0.85)), ((-1.6, -2.95, 6.7), (0.45, 1.3, 0.95)), ((1.75, -2.7, 6.55), (0.45, 1.2, 0.9)), ((0.1, 2.9, 6.95), (0.45, 1.2, 0.9))):
    g = elips(pos, uk, 0.9, 1.2)
    g.use_negative = True
for lateral, lengkung in ((-2.3, 0.35), (2.35, 0.75)):
    for i in range(26):
        t = i / 25
        z = -1.2 - 13.6 * t
        x = lateral + lengkung * t * t * 2.4
        lebar = 1.95 - 1.1 * t
        tebal = 3.3 - 1.8 * t
        elips((x, 0, z), (lebar, tebal, 1.0), 1.3, 1.3)

bpy.context.view_layer.objects.active = obj
obj.select_set(True)
bpy.ops.object.convert(target="MESH")
gigi = bpy.context.active_object
gigi.name = "gigi_molar_ilustrasi"

rem = gigi.modifiers.new("remesh", "REMESH")
rem.mode = "VOXEL"
rem.voxel_size = 0.09
bpy.ops.object.modifier_apply(modifier=rem.name)
hal = gigi.modifiers.new("halus", "CORRECTIVE_SMOOTH")
hal.iterations = 20
hal.factor = 0.6
hal.use_only_smooth = True
bpy.ops.object.modifier_apply(modifier=hal.name)
dec = gigi.modifiers.new("decimate", "DECIMATE")
dec.ratio = 0.35
bpy.ops.object.modifier_apply(modifier=dec.name)
sub = gigi.modifiers.new("sub", "SUBSURF")
sub.levels = 1
sub.render_levels = 2
bpy.ops.object.shade_smooth()

mat = bpy.data.materials.new("enamel_dan_akar")
mat.use_nodes = True
nt = mat.node_tree
for n in list(nt.nodes):
    nt.nodes.remove(n)
out = nt.nodes.new("ShaderNodeOutputMaterial")
coord = nt.nodes.new("ShaderNodeTexCoord")
sep = nt.nodes.new("ShaderNodeSeparateXYZ")
nt.links.new(coord.outputs["Object"], sep.inputs[0])
peta = nt.nodes.new("ShaderNodeMapRange")
peta.inputs["From Min"].default_value = -0.2
peta.inputs["From Max"].default_value = 0.9
nt.links.new(sep.outputs["Z"], peta.inputs["Value"])
noise = nt.nodes.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value = 3.0
noise.inputs["Detail"].default_value = 6.0

enamel = nt.nodes.new("ShaderNodeBsdfPrincipled")
enamel.inputs["Base Color"].default_value = (0.95, 0.94, 0.9, 1)
enamel.inputs["Roughness"].default_value = 0.22
enamel.inputs["Subsurface Weight"].default_value = 0.25
enamel.inputs["Subsurface Radius"].default_value = (1.0, 0.85, 0.7)
enamel.inputs["Subsurface Scale"].default_value = 0.6
enamel.inputs["Coat Weight"].default_value = 0.35
enamel.inputs["Coat Roughness"].default_value = 0.12

akar = nt.nodes.new("ShaderNodeBsdfPrincipled")
akar.inputs["Base Color"].default_value = (0.82, 0.72, 0.56, 1)
akar.inputs["Roughness"].default_value = 0.55
akar.inputs["Subsurface Weight"].default_value = 0.15
akar.inputs["Subsurface Radius"].default_value = (1.0, 0.8, 0.6)
akar.inputs["Subsurface Scale"].default_value = 0.5

campur = nt.nodes.new("ShaderNodeMixShader")
nt.links.new(peta.outputs["Result"], campur.inputs["Fac"])
nt.links.new(akar.outputs["BSDF"], campur.inputs[1])
nt.links.new(enamel.outputs["BSDF"], campur.inputs[2])
bump = nt.nodes.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = 0.04
nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
nt.links.new(bump.outputs["Normal"], enamel.inputs["Normal"])
nt.links.new(bump.outputs["Normal"], akar.inputs["Normal"])
nt.links.new(campur.outputs["Shader"], out.inputs["Surface"])
gigi.data.materials.append(mat)

gigi.rotation_euler = (math.radians(8), math.radians(-6), math.radians(28))
bpy.context.view_layer.update()
bpy.context.view_layer.update()
sudut = [gigi.matrix_world @ Vector(b) for b in gigi.bound_box]
pusat = sum(sudut, Vector()) / 8
gigi.location = gigi.location - pusat

cam_data = bpy.data.cameras.new("kamera")
cam_data.lens = 88
cam = bpy.data.objects.new("kamera", cam_data)
sc.collection.objects.link(cam)
cam.location = (0, -70, 30)
arah = Vector((0, 0, 0.4)) - cam.location
cam.rotation_euler = arah.to_track_quat("-Z", "Y").to_euler()
sc.camera = cam


def lampu(nama, energi, ukuran_lampu, lokasi, warna=(1, 1, 1)):
    d = bpy.data.lights.new(nama, "AREA")
    d.energy = energi
    d.size = ukuran_lampu
    d.color = warna
    o = bpy.data.objects.new(nama, d)
    o.location = lokasi
    o.rotation_euler = (Vector((0, 0, 0)) - Vector(lokasi)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(o)


lampu("kunci", 34000, 30, (-45, -40, 55), (1.0, 0.98, 0.95))
lampu("isi", 9000, 50, (55, -35, 0), (0.95, 0.97, 1.0))
lampu("tepi", 22000, 25, (25, 45, 30), (0.72, 1.0, 0.94))
lampu("bawah", 2500, 40, (0, -30, -40))

dunia = bpy.data.worlds.new("dunia")
dunia.use_nodes = True
dunia.node_tree.nodes["Background"].inputs["Color"].default_value = (0.8, 0.84, 0.84, 1)
dunia.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.3
sc.world = dunia

sc.render.engine = "CYCLES"
sc.cycles.samples = sampel
sc.cycles.use_denoising = True
sc.render.film_transparent = True
sc.render.resolution_x = ukuran
sc.render.resolution_y = ukuran
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGBA"
sc.render.image_settings.compression = 90
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Base Contrast"
sc.view_settings.exposure = 0.35
sc.render.filepath = keluar
bpy.ops.render.render(write_still=True)
print("SEGITIGA", sum(len(p.vertices) - 2 for p in gigi.data.polygons), "DIMENSI", [round(v, 2) for v in gigi.dimensions])
