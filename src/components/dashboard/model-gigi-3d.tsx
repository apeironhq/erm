"use client";

import { Canvas, useLoader, useThree, type ThreeEvent } from "@react-three/fiber";
import { Minus, MousePointer2, Plus, RotateCcw } from "lucide-react";
import Image from "next/image";
import * as React from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { pilihan, pilihanAktif } from "@/components/ui/pilihan";
import { cn } from "@/lib/cn";
import { mulaiGerak } from "./gerak-model";
import { fdiDariNama, infoGigi, SUDUT_KAMERA, tampilDiRahang, type Rahang, type SudutKamera } from "@/lib/model-gigi";

export const URL_MODEL = "/model/gigi-lengkap.glb";
const JARAK_AWAL = 4.6;
const JARAK_MIN = 1.8;
const JARAK_MAKS = 7.2;
const TEAL = new THREE.Color("#2bb3a8");

type Kendali = {
  zoom: (faktor: number) => void;
  sudut: (s: SudutKamera) => void;
};

function pasangLingkungan(scene: THREE.Scene, env: THREE.Texture | null) {
  scene.environment = env;
  scene.environmentIntensity = 0.3;
}

function aturRahang(objek: THREE.Object3D, rahang: Rahang) {
  objek.traverse((o) => {
    if (o instanceof THREE.Mesh) o.visible = tampilDiRahang(o.name, rahang);
  });
}

const ENAMEL = new THREE.Color("#ffffff");

function aturSorot(
  materi: Map<string, THREE.MeshPhysicalMaterial>,
  terpilih: number | null,
  sorot: number | null,
  tandai: Record<number, string> | undefined,
) {
  for (const [nama, m] of materi) {
    if (nama === "gusi") continue;
    const fdi = fdiDariNama(nama);
    const warna = fdi !== null ? tandai?.[fdi] : undefined;
    m.color.copy(ENAMEL);
    if (warna) m.color.lerp(new THREE.Color(warna), 0.6);
    m.emissiveIntensity = fdi !== null && fdi === terpilih ? 0.55 : fdi !== null && fdi === sorot ? 0.22 : 0;
  }
}

function Kontrol({
  onSiap,
  onGeser,
  jarakAwal,
}: {
  onSiap: (k: Kendali | null) => void;
  onGeser: () => void;
  jarakAwal: number;
}) {
  const { camera, gl, invalidate } = useThree();
  React.useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    c.enableDamping = true;
    c.dampingFactor = 0.12;
    c.enablePan = false;
    c.minDistance = JARAK_MIN;
    c.maxDistance = JARAK_MAKS;
    c.rotateSpeed = 0.7;
    c.zoomSpeed = 0.8;
    c.target.set(0, 0, 0);
    let animasi = 0;
    const ubah = () => invalidate();
    const mulai = () => onGeser();
    c.addEventListener("change", ubah);
    c.addEventListener("start", mulai);
    const langkah = () => {
      if (c.update()) {
        invalidate();
        animasi = requestAnimationFrame(langkah);
      } else animasi = 0;
    };
    c.addEventListener("change", () => {
      if (!animasi) animasi = requestAnimationFrame(langkah);
    });
    const pindah = (tujuan: THREE.Vector3) => {
      const reduksi = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduksi) {
        camera.position.copy(tujuan);
        c.update();
        invalidate();
        return;
      }
      const awal = camera.position.clone();
      const t0 = performance.now();
      const jalan = (t: number) => {
        const k = Math.min(1, (t - t0) / 420);
        const e = 1 - Math.pow(1 - k, 3);
        camera.position.lerpVectors(awal, tujuan, e);
        c.update();
        invalidate();
        if (k < 1) requestAnimationFrame(jalan);
      };
      requestAnimationFrame(jalan);
    };
    onSiap({
      zoom: (faktor) => {
        const jarak = THREE.MathUtils.clamp(camera.position.length() * faktor, JARAK_MIN, JARAK_MAKS);
        pindah(camera.position.clone().setLength(jarak));
      },
      sudut: (s) => {
        const [x, y, z] = SUDUT_KAMERA[s];
        pindah(new THREE.Vector3(x, y, z).setLength(s === "depan" ? jarakAwal : jarakAwal * 1.02));
      },
    });
    return () => {
      cancelAnimationFrame(animasi);
      c.dispose();
      onSiap(null);
    };
  }, [camera, gl, invalidate, onSiap, onGeser, jarakAwal]);
  return null;
}

function Lingkungan() {
  const { gl, scene, invalidate } = useThree();
  React.useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const ruang = new RoomEnvironment();
    const env = pmrem.fromScene(ruang, 0.04).texture;
    pasangLingkungan(scene, env);
    invalidate();
    return () => {
      pasangLingkungan(scene, null);
      env.dispose();
      ruang.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, invalidate]);
  return null;
}

function buatBayanganTekstur() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, "rgba(16,48,52,0.55)");
  grad.addColorStop(0.55, "rgba(16,48,52,0.18)");
  grad.addColorStop(1, "rgba(16,48,52,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Bayangan() {
  const tekstur = React.useMemo(() => buatBayanganTekstur(), []);
  React.useEffect(() => () => tekstur.dispose(), [tekstur]);
  return (
    <mesh position={[0, -0.86, 0.05]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-1}>
      <planeGeometry args={[2.8, 1.5]} />
      <meshBasicMaterial map={tekstur} transparent depthWrite={false} opacity={0.5} />
    </mesh>
  );
}

type Pilihan = { fdi: number | null; hover: number | null; titik: { x: number; y: number } | null };

function Model({
  rahang,
  terpilih,
  sorot,
  tandai,
  ayun,
  onHover,
  onPilih,
  onTampil,
}: {
  onTampil: () => void;
  ayun: boolean;
  rahang: Rahang;
  terpilih: number | null;
  sorot: number | null;
  tandai: Record<number, string> | undefined;
  onHover: (fdi: number | null, titik: { x: number; y: number } | null) => void;
  onPilih: (fdi: number | null) => void;
}) {
  const gltf = useLoader(GLTFLoader, URL_MODEL, (l) => {
    l.setMeshoptDecoder(MeshoptDecoder);
  });
  const { invalidate, gl } = useThree();
  const grup = React.useRef<THREE.Group>(null);
  // Model sudah ada di scene: beri tahu kartu agar kanvas ditampilkan dengan transisi halus.
  React.useEffect(() => {
    invalidate();
    const t = requestAnimationFrame(() => onTampil());
    return () => cancelAnimationFrame(t);
  }, [invalidate, onTampil]);
  const terpilihRef = React.useRef(terpilih);
  const gerak = React.useRef<ReturnType<typeof mulaiGerak> | null>(null);
  const { objek, materi } = React.useMemo(() => {
    const root = gltf.scene.clone(true);
    const materi = new Map<string, THREE.MeshPhysicalMaterial>();
    const gusi = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      color: "#ffffff",
      roughness: 0.5,
      clearcoat: 0.55,
      clearcoatRoughness: 0.32,
      sheen: 0.8,
      sheenColor: new THREE.Color("#ffb7ae"),
      sheenRoughness: 0.45,
    });
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.computeVertexNormals();
      if (o.name.startsWith("gusi")) {
        o.material = gusi;
        return;
      }
      const m = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        color: "#f4efe4",
        roughness: 0.34,
        clearcoat: 0.65,
        clearcoatRoughness: 0.14,
        specularIntensity: 0.7,
        ior: 1.62,
        sheen: 0.25,
        sheenColor: new THREE.Color("#fff6e8"),
        emissive: TEAL,
        emissiveIntensity: 0,
      });
      o.material = m;
      materi.set(o.name, m);
    });
    materi.set("gusi", gusi);
    const kotak = new THREE.Box3().setFromObject(root);
    const pusat = kotak.getCenter(new THREE.Vector3());
    const ukuran = kotak.getSize(new THREE.Vector3());
    const skala = 2.1 / Math.max(ukuran.x, ukuran.y, ukuran.z);
    root.position.copy(pusat.multiplyScalar(-skala));
    root.scale.setScalar(skala);
    return { objek: root, materi };
  }, [gltf]);

  React.useEffect(
    () => () => {
      for (const m of new Set(materi.values())) m.dispose();
    },
    [materi],
  );

  React.useEffect(() => {
    aturRahang(objek, rahang);
    invalidate();
  }, [objek, rahang, invalidate]);

  React.useEffect(() => {
    if (!grup.current) return;
    const g = mulaiGerak({
      grup: grup.current,
      objek,
      materi,
      kanvas: gl.domElement,
      invalidate,
      ayun,
      terpilih: () => terpilihRef.current,
    });
    gerak.current = g;
    return () => {
      g.hentikan();
      gerak.current = null;
    };
  }, [objek, materi, gl, invalidate, ayun]);

  React.useEffect(() => {
    terpilihRef.current = terpilih;
    aturSorot(materi, terpilih, sorot, tandai);
    gerak.current?.pilih();
    invalidate();
  }, [materi, terpilih, sorot, tandai, invalidate]);

  const cari = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    for (const hit of e.intersections) {
      if (!hit.object.visible) continue;
      const fdi = fdiDariNama(hit.object.name);
      if (fdi !== null) return fdi;
      if (hit.object.name.startsWith("gusi")) return null;
    }
    return null;
  };

  return (
    <group ref={grup}>
      <primitive
        object={objek}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          onHover(cari(e), { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY });
        }}
        onPointerOut={() => onHover(null, null)}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          if (e.delta > 6) return;
          e.stopPropagation();
          onPilih(cari(e));
        }}
      />
    </group>
  );
}

const TOMBOL =
  "flex size-10 items-center justify-center rounded-full border glass-strong text-foreground transition-colors hover:text-primary-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

useLoader.preload(GLTFLoader, URL_MODEL, (l) => {
  l.setMeshoptDecoder(MeshoptDecoder);
});

/** Keadaan memuat yang netral: bayangan dasar dan keterangan, tanpa gambar pengganti. */
export function MemuatModel() {
  return (
    <div
      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3"
      role="status"
      data-model-memuat
    >
      <div aria-hidden className="h-3 w-48 rounded-[50%] bg-foreground/5 blur-[6px]" />
      <p className="text-caption text-muted-foreground">Memuat model 3D…</p>
    </div>
  );
}

export type PropsModelGigi = {
  onGagal: () => void;
  pilih?: number | null;
  onPilih?: (fdi: number | null) => void;
  tandai?: Record<number, string>;
  jarak?: number;
  gambarSudut?: boolean;
  onSorot?: (fdi: number | null) => void;
};

export default function ModelGigi3D({
  onGagal,
  pilih,
  onPilih,
  tandai,
  jarak = JARAK_AWAL,
  gambarSudut,
  onSorot,
}: PropsModelGigi) {
  const kendali = React.useRef<Kendali | null>(null);
  const onSiap = React.useCallback((k: Kendali | null) => {
    kendali.current = k;
  }, []);
  const [rahang, setRahang] = React.useState<Rahang>("keduanya");
  const [sudut, setSudut] = React.useState<SudutKamera | null>("depan");
  const [p, setP] = React.useState<Pilihan>({ fdi: null, hover: null, titik: null });
  const hapusSudut = React.useCallback(() => setSudut(null), []);
  const [tampil, setTampil] = React.useState(false);
  const onTampil = React.useCallback(() => setTampil(true), []);
  React.useEffect(() => {
    onSorot?.(p.hover);
  }, [p.hover, onSorot]);
  const fdiPilih = pilih !== undefined ? pilih : p.fdi;
  const info = fdiPilih !== null ? infoGigi(fdiPilih) : null;
  const pilihGigi = (fdi: number | null) => {
    if (onPilih) onPilih(fdi);
    else setP((v) => ({ ...v, fdi: fdi === v.fdi ? null : fdi }));
  };
  const infoHover = p.hover !== null ? infoGigi(p.hover) : null;

  const pilihSudut = (s: SudutKamera) => {
    setSudut(s);
    if (s === "oklusal") setRahang("bawah");
    kendali.current?.sudut(s);
  };

  return (
    <div className="relative flex h-full min-h-[380px] w-full min-w-0 flex-1 flex-col" data-model-gigi-3d>
      <div className="flex min-h-0 min-w-0 flex-1 gap-4">
        <div
          className="relative min-h-0 min-w-0 flex-1 overflow-hidden"
          role="img"
          aria-label="Model 3D gigi permanen lengkap dengan gusi. Seret untuk memutar, gulir untuk memperbesar."
        >
          <Canvas
            resize={{ debounce: 0 }}
            frameloop="demand"
            dpr={[1, 2]}
            camera={{ fov: 30, position: [0, 0.25, jarak], near: 0.05, far: 40 }}
            gl={{ antialias: true, alpha: true, powerPreference: "default" }}
            onCreated={({ gl }) => {
              gl.toneMapping = THREE.NeutralToneMapping;
              gl.toneMappingExposure = 0.96;
              gl.domElement.addEventListener("webglcontextlost", (e) => {
                e.preventDefault();
                onGagal();
              });
            }}
            onPointerMissed={() => {
              if (!onPilih) setP((v) => ({ ...v, fdi: null }));
            }}
            style={{
              position: "absolute",
              inset: 0,
              cursor: p.hover !== null ? "pointer" : "grab",
              touchAction: "none",
              opacity: tampil ? 1 : 0,
              transition: "opacity 320ms cubic-bezier(0.2, 0, 0, 1)",
            }}
          >
            <Lingkungan />
            <hemisphereLight args={["#fffaf2", "#e6c9c6", 0.4]} />
            <directionalLight position={[-3.6, 2.6, 2.6]} intensity={1.75} color="#fff1df" />
            <directionalLight position={[3.4, 0.6, 2.2]} intensity={0.38} color="#f4f6ff" />
            <directionalLight position={[0, 0.2, 5]} intensity={0.32} color="#fff8ef" />
            <directionalLight position={[0.5, 2.8, -4]} intensity={1.15} color="#ffffff" />
            <Bayangan />
            <React.Suspense fallback={null}>
              <Model
                rahang={rahang}
                terpilih={fdiPilih}
                sorot={p.hover}
                tandai={tandai}
                ayun={!gambarSudut}
                onHover={(fdi, titik) =>
                  setP((v) => (v.hover === fdi && fdi === null ? v : { ...v, hover: fdi, titik }))
                }
                onPilih={pilihGigi}
                onTampil={onTampil}
              />
            </React.Suspense>
            <Kontrol onSiap={onSiap} onGeser={hapusSudut} jarakAwal={jarak} />
          </Canvas>
          {!tampil && <MemuatModel />}

          {infoHover && p.titik && (
            <div
              className="pointer-events-none absolute z-10 rounded-[12px] border glass-strong px-3 py-1.5 text-caption font-medium whitespace-nowrap"
              style={{ left: p.titik.x + 14, top: p.titik.y + 14 }}
            >
              Gigi {infoHover.fdi} · {infoHover.jenis}
            </div>
          )}

          <div className="absolute top-1/2 right-3 z-10 flex -translate-y-1/2 flex-col gap-2">
            <span
              className={cn(TOMBOL, "pointer-events-none text-primary-text")}
              aria-hidden
              title="Seret untuk memutar"
            >
              <MousePointer2 className="size-[18px]" />
            </span>
            <button
              type="button"
              className={TOMBOL}
              aria-label="Perbesar model 3D"
              onClick={() => kendali.current?.zoom(0.8)}
            >
              <Plus className="size-[18px]" />
            </button>
            <button
              type="button"
              className={TOMBOL}
              aria-label="Perkecil model 3D"
              onClick={() => kendali.current?.zoom(1.25)}
            >
              <Minus className="size-[18px]" />
            </button>
            <button
              type="button"
              className={TOMBOL}
              aria-label="Atur ulang tampilan"
              onClick={() => {
                setRahang("keduanya");
                setP({ fdi: null, hover: null, titik: null });
                onPilih?.(null);
                pilihSudut("depan");
              }}
            >
              <RotateCcw className="size-[18px]" />
            </button>
          </div>

          {info && !gambarSudut && (
            <div className="absolute top-3 left-3 z-10 rounded-[16px] border glass-strong px-4 py-3" aria-live="polite">
              <p className="text-caption font-medium text-muted-foreground">Gigi terpilih</p>
              <p className="text-panel font-semibold">
                {info.fdi} · {info.jenis}
              </p>
              <p className="text-caption text-muted-foreground">Rahang {info.posisi}</p>
            </div>
          )}
        </div>
        {gambarSudut && (
          <div role="group" aria-label="Sudut pandang" className="flex w-[132px] shrink-0 flex-col gap-2.5">
            {(Object.keys(SUDUT_KAMERA) as SudutKamera[]).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={sudut === s}
                aria-label={`Sudut ${s}`}
                onClick={() => pilihSudut(s)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-field px-1.5 pt-1.5 pb-2",
                  pilihan,
                  sudut === s && pilihanAktif,
                )}
              >
                <Image
                  src={`/ilustrasi/sudut-${s}.webp`}
                  unoptimized
                  alt=""
                  width={120}
                  height={80}
                  className="h-[68px] w-full object-contain"
                />
                <span
                  className={cn("text-caption capitalize", sudut === s ? "text-primary-text" : "text-muted-foreground")}
                >
                  {s}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
        {!gambarSudut && (
          <div role="group" aria-label="Sudut pandang" className="flex gap-1 rounded-full border glass p-1">
            {(Object.keys(SUDUT_KAMERA) as SudutKamera[]).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={sudut === s}
                onClick={() => pilihSudut(s)}
                className={cn(
                  "h-9 rounded-full px-3.5 text-body capitalize transition-colors",
                  sudut === s
                    ? "bg-primary-fill font-semibold text-primary-on"
                    : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                )}
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <div role="group" aria-label="Rahang" className="flex gap-1 rounded-full border glass p-1">
          {(["keduanya", "atas", "bawah"] as Rahang[]).map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={rahang === r}
              onClick={() => setRahang(r)}
              className={cn(
                "h-9 rounded-full px-3.5 text-body capitalize transition-colors",
                rahang === r
                  ? "bg-primary-fill font-semibold text-primary-on"
                  : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
              )}
            >
              {r === "keduanya" ? "Kedua rahang" : `Rahang ${r}`}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
