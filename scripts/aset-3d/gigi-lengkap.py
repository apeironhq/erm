import math
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
keluar_glb = argv[0] if argv else "gigi-lengkap.glb"
keluar_png = argv[1] if len(argv) > 1 else ""

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc["sumber"] = "Dibuat prosedural oleh proyek BrinaDental ERM (scripts/aset-3d/gigi-lengkap.py)"
sc["lisensi"] = "Milik proyek"
sc["generik"] = True
sc["divalidasi_dokter"] = False
random.seed(7)

GIGI_ATAS = {
    1: ("insisif", 8.6, 7.0, 10.6),
    2: ("insisif", 6.6, 6.2, 9.2),
    3: ("kaninus", 7.6, 8.0, 10.2),
    4: ("premolar", 7.0, 9.0, 8.4),
    5: ("premolar", 6.6, 9.0, 7.8),
    6: ("molar_atas", 10.2, 11.0, 7.4),
    7: ("molar_atas", 9.2, 11.0, 7.0),
    8: ("molar_atas", 8.6, 10.4, 6.6),
}
GIGI_BAWAH = {
    1: ("insisif", 5.2, 5.9, 9.2),
    2: ("insisif", 5.8, 6.2, 9.6),
    3: ("kaninus", 6.9, 7.6, 10.8),
    4: ("premolar", 7.0, 7.8, 8.4),
    5: ("premolar", 7.1, 8.2, 8.0),
    6: ("molar_bawah", 11.0, 10.4, 7.4),
    7: ("molar_bawah", 10.4, 10.1, 7.0),
    8: ("molar_bawah", 10.0, 9.8, 6.8),
}

N_KELILING = 28


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def profil(jenis, s):
    if s < 0:
        k = 1 + s * 0.12
        return 0.66 * k, 0.78 * k
    lebar = 0.7 + 0.3 * smooth(0.0, 0.38, s)
    tebal = 0.84 + 0.16 * smooth(0.0, 0.25, s)
    if jenis == "insisif":
        tebal = (0.84 + 0.16 * smooth(0.0, 0.22, s)) * (1 - 0.72 * smooth(0.28, 1.0, s))
        lebar *= 1 - 0.05 * smooth(0.85, 1.0, s)
    elif jenis == "kaninus":
        tebal *= 1 - 0.42 * smooth(0.45, 1.0, s)
        lebar *= 1 - 0.42 * smooth(0.66, 1.0, s)
    elif jenis == "premolar":
        tebal *= 1 - 0.1 * smooth(0.6, 1.0, s)
        lebar *= 1 - 0.12 * smooth(0.7, 1.0, s)
    else:
        lebar *= 1 - 0.08 * smooth(0.7, 1.0, s)
        tebal *= 1 - 0.1 * smooth(0.7, 1.0, s)
    return lebar, tebal


def penampang(w, t, n, cembung):
    pts = []
    for i in range(N_KELILING):
        th = 2 * math.pi * i / N_KELILING
        c, s = math.cos(th), math.sin(th)
        x = (w / 2) * math.copysign(abs(c) ** (2 / n), c)
        y = (t / 2) * math.copysign(abs(s) ** (2 / n), s)
        if y < 0:
            y -= cembung * t * (1 - min(1.0, (2 * x / w) ** 2))
        pts.append((x, y))
    return pts


def puncak(jenis, x, y, w, t):
    if jenis == "premolar":
        bukal = math.exp(-((x / (w * 0.3)) ** 2 + ((y + t * 0.2) / (t * 0.22)) ** 2))
        lingual = math.exp(-((x / (w * 0.28)) ** 2 + ((y - t * 0.22) / (t * 0.2)) ** 2))
        return 1.4 * bukal + 0.9 * lingual
    if jenis.startswith("molar"):
        if jenis == "molar_atas":
            tonjol = [(-0.24, -0.22, 1.3), (0.24, -0.2, 1.2), (-0.2, 0.22, 1.25), (0.22, 0.22, 0.9)]
        else:
            tonjol = [(-0.28, -0.22, 1.2), (0.02, -0.25, 1.15), (0.3, -0.18, 0.9), (-0.22, 0.22, 1.3), (0.22, 0.22, 1.2)]
        return sum(
            k * math.exp(-(((x / w) - fx) ** 2 + ((y / t) - fy) ** 2) / 0.018) for fx, fy, k in tonjol
        )
    return 0.0


def buat_mahkota(jenis, w, t, h):
    bm = bmesh.new()
    n_eksp = 2.4 if jenis in ("insisif", "kaninus") else 2.9
    cembung = {"insisif": 0.09, "kaninus": 0.1, "premolar": 0.06}.get(jenis, 0.05)
    tingkat = [-0.55, -0.35, -0.15, 0.0, 0.08, 0.18, 0.3, 0.42, 0.55, 0.68, 0.8, 0.9, 0.97]
    cincin = []
    for s in tingkat:
        lf, tf = profil(jenis, s)
        z = s * h
        ring = []
        for x, y in penampang(w * lf, t * tf, n_eksp, cembung):
            ring.append(bm.verts.new((x, y, z)))
        cincin.append(ring)
    for a, b in zip(cincin, cincin[1:]):
        for i in range(N_KELILING):
            j = (i + 1) % N_KELILING
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bawah = bm.verts.new((0, 0, tingkat[0] * h - 0.4))
    for i in range(N_KELILING):
        bm.faces.new((cincin[0][(i + 1) % N_KELILING], cincin[0][i], bawah))
    atas = cincin[-1]
    if jenis == "insisif":
        z_tepi = h
        for v in atas:
            v.co.z = z_tepi - 0.25 * (2 * v.co.x / w) ** 4
        tengah = bm.verts.new((0, 0, z_tepi + 0.05))
    elif jenis == "kaninus":
        for v in atas:
            v.co.z = h * 0.97 - 0.9 * abs(v.co.x) / (w * 0.25)
        tengah = bm.verts.new((0, -t * 0.05, h * 1.04))
    else:
        tengah = bm.verts.new((0, 0, h * 0.86))
        for v in atas:
            v.co.z = h * 0.95 + puncak(jenis, v.co.x, v.co.y, w, t) * 0.55
    if jenis in ("premolar", "molar_atas", "molar_bawah"):
        dalam = []
        for v in atas:
            p = Vector((v.co.x * 0.55, v.co.y * 0.55, 0))
            p.z = h * 0.9 + puncak(jenis, p.x, p.y, w, t) * 0.9
            dalam.append(bm.verts.new(p))
        for i in range(N_KELILING):
            j = (i + 1) % N_KELILING
            bm.faces.new((atas[i], atas[j], dalam[j], dalam[i]))
        for i in range(N_KELILING):
            bm.faces.new((dalam[i], dalam[(i + 1) % N_KELILING], tengah))
    else:
        for i in range(N_KELILING):
            bm.faces.new((atas[i], atas[(i + 1) % N_KELILING], tengah))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def warna_gigi(z, h, x, w):
    s = max(0.0, min(1.0, z / h))
    servikal = (0.86, 0.72, 0.52)
    tengah = (0.95, 0.9, 0.8)
    insisal = (0.9, 0.9, 0.88)
    if s < 0.45:
        k = smooth(0.0, 0.45, s)
        c = [servikal[i] * (1 - k) + tengah[i] * k for i in range(3)]
    else:
        k = smooth(0.7, 1.0, s)
        c = [tengah[i] * (1 - k) + insisal[i] * k for i in range(3)]
    tepi = smooth(0.35, 0.5, abs(x) / max(w, 0.1))
    return tuple(c[i] * (1 - 0.06 * tepi) for i in range(3)) + (1.0,)


def jadi_objek(nama, bm, subdiv, target, pewarna):
    me = bpy.data.meshes.new(nama)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(nama, me)
    sc.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    if subdiv:
        m = ob.modifiers.new("sub", "SUBSURF")
        m.levels = subdiv
        m.render_levels = subdiv
        bpy.ops.object.modifier_apply(modifier=m.name)
    jumlah = sum(len(p.vertices) - 2 for p in me.polygons)
    if jumlah > target:
        d = ob.modifiers.new("dec", "DECIMATE")
        d.ratio = target / jumlah
        bpy.ops.object.modifier_apply(modifier=d.name)
    lapis = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    for poly in me.polygons:
        for li in poly.loop_indices:
            lapis.data[li].color = pewarna(me.vertices[me.loops[li].vertex_index].co)
    bpy.ops.object.shade_smooth()
    return ob


def lengkung(a, b, n=600):
    pts = [Vector((a * math.sin(math.pi / 2 * i / n), -b * math.cos(math.pi / 2 * i / n), 0)) for i in range(n + 1)]
    jarak = [0.0]
    for i in range(1, len(pts)):
        jarak.append(jarak[-1] + (pts[i] - pts[i - 1]).length)
    return pts, jarak


def titik_di(pts, jarak, d):
    d = max(0.0, min(jarak[-1], d))
    j = min(range(len(jarak)), key=lambda k: abs(jarak[k] - d))
    j0, j1 = max(j - 2, 0), min(j + 2, len(pts) - 1)
    tangen = (pts[j1] - pts[j0]).normalized()
    luar = Vector((tangen.y, -tangen.x, 0)).normalized()
    if luar.y > 0 and abs(pts[j].x) < 1:
        luar = -luar
    if luar.dot(pts[j] - Vector((0, -10, 0))) < 0:
        luar = -luar
    return pts[j], tangen, luar


def rahang(atas):
    tabel = GIGI_ATAS if atas else GIGI_BAWAH
    a, b = (26.5, 42.0) if atas else (24.0, 38.6)
    pts, jarak = lengkung(a, b)
    arah = -1 if atas else 1
    z_servikal = 1.2 if atas else -1.2
    hasil = []
    pusat_gigi = []
    s = -0.3
    for p in range(1, 9):
        jenis, w, t, h = tabel[p]
        tengah = s + w / 2
        spee_p = 0.0 if atas else 0.35 * smooth(3, 7, p)
        pusat_gigi.append((tengah, w, t, h, jenis, p, -arah * (h + 0.35) + spee_p))
        s += w - (0.25 if p <= 3 else 0.1)
    for sisi in (-1, 1):
        kuadran = (1 if sisi < 0 else 2) if atas else (4 if sisi < 0 else 3)
        for tengah, w, t, h, jenis, p, _zc in pusat_gigi:
            pos, tangen, luar = titik_di(pts, jarak, tengah)
            pos = Vector((pos.x * sisi, pos.y, 0))
            tangen = Vector((tangen.x * sisi, tangen.y, 0))
            luar = Vector((luar.x * sisi, luar.y, 0))
            miring = {1: 0.24, 2: 0.22, 3: 0.14, 4: 0.06, 5: 0.04}.get(p, 0.0) if atas else {1: 0.1, 2: 0.1, 3: 0.02}.get(p, -0.04)
            spee = 0.0 if atas else 0.35 * smooth(3, 7, p)
            naik = Vector((0, 0, arah))
            sumbu = (naik * math.cos(miring) + luar * math.sin(miring)).normalized()
            depan = -luar
            depan = (depan - sumbu * depan.dot(sumbu)).normalized()
            kanan = depan.cross(sumbu).normalized()
            m = Matrix(((kanan.x, -depan.x, sumbu.x, 0), (kanan.y, -depan.y, sumbu.y, 0), (kanan.z, -depan.z, sumbu.z, 0), (0, 0, 0, 1)))
            z_c = -arah * (h + 0.35) + spee
            pangkal = Vector((pos.x, pos.y, z_c))
            m.translation = pangkal - sumbu * 0.0
            bm = buat_mahkota(jenis, w, t, h)
            pewarna = lambda co, h=h, w=w: warna_gigi(co.z, h, co.x, w)
            nama = f"gigi_{kuadran}{p}"
            ob = jadi_objek(nama, bm, 1, 6000, pewarna)
            ob.data.transform(m)
            if m.to_3x3().determinant() < 0:
                ob.data.flip_normals()
            ob.data.update()
            hasil.append(ob)
    return hasil, pts, jarak, pusat_gigi, a, b


def warna_gusi(z_rel, kedalaman, acak):
    tepi = (0.96, 0.52, 0.46)
    dasar = (0.86, 0.32, 0.33)
    k = smooth(0.0, 1.0, kedalaman)
    c = [tepi[i] * (1 - k) + dasar[i] * k for i in range(3)]
    return tuple(max(0.0, min(1.0, c[i] * (1 + acak))) for i in range(3)) + (1.0,)


def gusi(nama, atas, pts, jarak, pusat_gigi):
    arah = -1 if atas else 1
    tinggi = 8.5
    panjang = pusat_gigi[-1][0] + pusat_gigi[-1][1] / 2 + 2.5
    batas = [-0.3]
    s = -0.3
    for g in pusat_gigi:
        s += g[1] - (0.25 if g[5] <= 3 else 0.1)
        batas.append(s)

    def terdekat(d):
        return min(pusat_gigi, key=lambda g: abs(g[0] - d))

    def papila(d):
        if d < 0.5:
            return 1.0
        return math.exp(-((min(abs(d - b) for b in batas[1:]) / 2.3) ** 2))

    def cej(d):
        urut = sorted(pusat_gigi, key=lambda g: g[0])
        if d <= urut[0][0]:
            return urut[0][6]
        for g0, g1 in zip(urut, urut[1:]):
            if g0[0] <= d <= g1[0]:
                k = smooth(g0[0], g1[0], d)
                return g0[6] * (1 - k) + g1[6] * k
        return urut[-1][6]

    def eminensia(d):
        g = terdekat(d)
        return math.exp(-(((d - g[0]) / (g[1] * 0.34)) ** 2))

    n_u = 130
    profil_n = 26
    bm = bmesh.new()
    warna = bm.verts.layers.float_color.new("Col")
    baris = []
    for sisi in (-1, 1):
        rentang = range(n_u, 0, -1) if sisi < 0 else range(0, n_u + 1)
        for iu in rentang:
            d = panjang * iu / n_u
            pos, tangen, luar = titik_di(pts, jarak, min(d, jarak[-1]))
            pos = Vector((pos.x * sisi, pos.y, 0))
            luar = Vector((luar.x * sisi, luar.y, 0))
            if d > jarak[-1]:
                pos = pos + Vector((tangen.x * sisi, tangen.y, 0)) * (d - jarak[-1])
            ujung = smooth(panjang - 4.0, panjang, d)
            t = terdekat(d)[2]
            zm = cej(d) + arah * (0.35 + 2.0 * papila(d))
            ring = []
            for k in range(profil_n):
                f = k / profil_n
                if f <= 0.62:
                    phi = (f / 0.62) * math.pi
                    labial = t * 0.5 + 0.3 + (1.3 + 1.0 * eminensia(d)) * math.sin(min(phi, math.pi / 2)) ** 0.6
                    lingual = t * 0.5 + 0.3 + 1.1 * math.sin(min(math.pi - phi, math.pi / 2)) ** 0.6
                    x = math.cos(phi) * (labial if phi < math.pi / 2 else lingual)
                    kz = math.sin(phi) ** 0.5
                    z = zm * (1 - kz) + (cej(d) - arah * tinggi) * kz
                    dalam = math.sin(phi) ** 0.7
                else:
                    g = (f - 0.62) / 0.38
                    x = -(t * 0.5 + 0.3) * math.cos(g * math.pi)
                    z = zm - arah * 2.2 * math.sin(g * math.pi)
                    dalam = 0.2
                x *= 1 - 0.8 * ujung
                z = z * (1 - 0.7 * ujung) + (cej(d) - arah * tinggi * 0.45) * 0.7 * ujung
                v = bm.verts.new(pos + luar * x + Vector((0, 0, z)))
                v[warna] = warna_gusi(0, dalam, (random.random() - 0.5) * 0.06)
                ring.append(v)
            baris.append(ring)
    for a_, b_ in zip(baris, baris[1:]):
        for i in range(profil_n):
            j = (i + 1) % profil_n
            bm.faces.new((a_[i], a_[j], b_[j], b_[i]))
    for ring in (baris[0], baris[-1]):
        c = sum((v.co for v in ring), Vector()) / len(ring)
        cv = bm.verts.new(c)
        cv[warna] = warna_gusi(0, 0.6, 0)
        for i in range(profil_n):
            bm.faces.new((ring[i], ring[(i + 1) % profil_n], cv))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(nama)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(nama, me)
    sc.collection.objects.link(ob)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    sub = ob.modifiers.new("sub", "SUBSURF")
    sub.levels = 2
    tex = bpy.data.textures.new(nama + "_bintik", "CLOUDS")
    tex.noise_scale = 0.55
    dis = ob.modifiers.new("bintik", "DISPLACE")
    dis.texture = tex
    dis.strength = 0.12
    dis.mid_level = 0.5
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    jumlah = sum(len(p.vertices) - 2 for p in me.polygons)
    if jumlah > 16000:
        d = ob.modifiers.new("dec", "DECIMATE")
        d.ratio = 16000 / jumlah
        bpy.ops.object.modifier_apply(modifier=d.name)
    bpy.ops.object.shade_smooth()
    return ob


semua = []
for atas in (True, False):
    gigi, pts, jarak, pusat_gigi, a, b = rahang(atas)
    semua += gigi
    semua.append(gusi("gusi_atas" if atas else "gusi_bawah", atas, pts, jarak, pusat_gigi))

bpy.context.view_layer.update()
for o in semua:
    o.data.transform(Matrix.Scale(0.01, 4))
    o.data.update()

enamel = bpy.data.materials.new("enamel")
enamel.use_nodes = True
bsdf = next(n for n in enamel.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
vc = enamel.node_tree.nodes.new("ShaderNodeVertexColor")
vc.layer_name = "Col"
enamel.node_tree.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value = 0.22
mat_gusi = bpy.data.materials.new("gusi")
mat_gusi.use_nodes = True
gb = next(n for n in mat_gusi.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
vg = mat_gusi.node_tree.nodes.new("ShaderNodeVertexColor")
vg.layer_name = "Col"
mat_gusi.node_tree.links.new(vg.outputs["Color"], gb.inputs["Base Color"])
gb.inputs["Roughness"].default_value = 0.45
for o in semua:
    o.data.materials.clear()
    o.data.materials.append(mat_gusi if o.name.startswith("gusi") else enamel)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=keluar_glb, export_format="GLB", export_extras=True, export_apply=True, export_yup=True, use_selection=True
)
print("SEGITIGA", sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in semua), "OBJEK", len(semua))

if keluar_png:
    cam = bpy.data.objects.new("kamera", bpy.data.cameras.new("kamera"))
    cam.data.angle = math.radians(30)
    sc.collection.objects.link(cam)
    cam.location = (0.0, -2.1, 0.25)
    cam.rotation_euler = (Vector((0, -0.12, 0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    for nm, en, loc in (("k", 45, (-0.8, -1.4, 1.0)), ("i", 18, (1.2, -1.0, 0.1)), ("t", 35, (0.3, 1.2, 0.9))):
        dl = bpy.data.lights.new(nm, "AREA")
        dl.energy = en
        dl.size = 1.2
        lo = bpy.data.objects.new(nm, dl)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(lo)
    dunia = bpy.data.worlds.new("dunia")
    dunia.use_nodes = True
    dunia.node_tree.nodes["Background"].inputs["Color"].default_value = (0.9, 0.92, 0.93, 1)
    dunia.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.35
    sc.world = dunia
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 48
    sc.cycles.use_denoising = True
    sc.render.film_transparent = True
    sc.view_settings.view_transform = "AgX"
    sc.render.resolution_x = 1000
    sc.render.resolution_y = 700
    sc.render.filepath = keluar_png
    bpy.ops.render.render(write_still=True)
    cam.location = (1.35, -1.55, 0.55)
    cam.rotation_euler = (Vector((0, -0.08, 0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = keluar_png.replace(".png", "-serong.png")
    bpy.ops.render.render(write_still=True)
