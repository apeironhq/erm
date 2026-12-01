# Workflow Blender untuk Aset Gigi

## Lingkungan di mesin ini

- Blender 5.2.1 LTS: `C:\Program Files\Blender Foundation\Blender 5.2\blender.exe` (tidak ada di PATH).
- Dua jalur MCP, keduanya hanya `localhost`:

| MCP | Port | Cara dipakai | Catatan |
|---|---|---|---|
| Ekstensi resmi Blender Lab `mcp` 1.0.3 | 9876 | Tool `mcp__Blender__*` di Claude desktop | Auto-start saat Blender dibuka |
| MCP for Blender (ahujasid) 2.4.0, addon `blender_mcp` | 9877 | Server `blender` di Claude Code (`claude mcp get blender`) | Auto-start mati; klik **Connect to Claude** di panel samping (N → BlenderMCP) atau jalankan `bpy.ops.blendermcp.start_server()`. `DISABLE_TELEMETRY=true`. Integrasi Poly Haven, Sketchfab, Hyper3D, Hunyuan, Tripo, Meshy, World Labs, Poly Pizza dibiarkan mati. |

- Jangan mengaktifkan "Allow Remote Connections" atau bind selain `localhost`.
- Jangan mengaktifkan telemetry consent di preferensi addon.

## Membuat atau menyunting aset

1. Mulai dari berkas kerja terpisah (`aset-3d/kerja/<nama>.blend`), bukan startup file.
2. Satuan scene: metrik, skala 1.0. Modelkan setiap gigi sebagai objek terpisah bernama `gigi_<FDI>`; gusi `gusi_atas`/`gusi_bawah`.
3. Bila permukaan perlu dipilih, pisahkan face per permukaan menjadi objek anak `gigi_<FDI>__<KODE>` (Edit Mode → pilih face → `P` Separate → Selection). Batas permukaan wajib divalidasi dokter gigi.
4. Isi custom properties (Object Properties → Custom Properties) pada objek root: `sumber`, `lisensi`, `atribusi`, `dibuat`, `generik`, `divalidasi_dokter`. Properti ini diekspor sebagai glTF `extras`.
5. Material Principled BSDF tanpa tekstur kecuali benar-benar perlu (lihat `materials-and-lighting.md`).
6. Apply transform: `Ctrl+A` → All Transforms. Origin ke pusat mahkota: Object → Set Origin → Origin to Geometry.

## Lewat MCP (contoh Python)

```python
import bpy
o = bpy.data.objects["gigi_11"]
o["sumber"] = "dibuat di Blender oleh tim BrinaDental"
o["lisensi"] = "MIT"
bpy.ops.object.select_all(action="DESELECT")
for x in bpy.data.objects:
    if x.name.startswith(("gigi_", "gusi_")):
        x.select_set(True)
bpy.ops.export_scene.gltf(filepath=r"C:\path\model.glb", export_format="GLB", use_selection=True,
                          export_extras=True, export_apply=True, export_yup=True)
```

Kembalikan `result` berupa dict JSON dari kode yang dijalankan lewat `execute_blender_code` agar hasil dapat diverifikasi.

## Ekspor glTF

- Format GLB, `Include → Selected Objects` atau collection khusus, `Custom Properties` aktif, `Apply Modifiers` aktif, `+Y Up` aktif.
- Kompresi: biarkan mati di Blender, lalu jalankan `scripts/optimize-model.py` agar konsisten (Meshopt atau Draco).
- Validasi: `scripts/validate-model.py` setelah setiap ekspor.

## Optimasi mesh

- Decimate (Collapse) per gigi dengan rasio yang menjaga siluet mahkota; periksa visual dari tampilan depan dan oklusal.
- Hapus face/vertex ganda (Mesh → Clean Up → Merge by Distance), recalculate normals (Shift+N).
- Shade Auto Smooth untuk enamel; hindari subdivision yang tidak di-apply.
- Hapus data tak terpakai: File → Clean Up → Purge Unused Data.
