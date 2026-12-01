import * as THREE from "three";
import { fdiDariNama } from "@/lib/model-gigi";

type Opsi = {
  grup: THREE.Group;
  objek: THREE.Object3D;
  materi: Map<string, THREE.MeshPhysicalMaterial>;
  kanvas: HTMLElement;
  invalidate: () => void;
  ayun: boolean;
  terpilih: () => number | null;
};

const INTRO = 1300;
const DENYUT = 1600;

function easeOut(k: number) {
  return 1 - Math.pow(1 - k, 3);
}

export function mulaiGerak({ grup, objek, materi, kanvas, invalidate, ayun, terpilih }: Opsi) {
  const reduksi = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const gigi: { mesh: THREE.Mesh; arah: THREE.Vector3; fdi: number; p: number }[] = [];
  objek.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const fdi = fdiDariNama(o.name);
    if (fdi === null) return;
    o.geometry.computeBoundingBox();
    const c = o.geometry.boundingBox!.getCenter(new THREE.Vector3());
    const ukuran = o.geometry.boundingBox!.getSize(new THREE.Vector3()).length();
    const arah = new THREE.Vector3(c.x, 0, c.z);
    if (arah.lengthSq() > 0) arah.normalize().multiplyScalar(ukuran * 0.16);
    o.userData.posisiAsal = o.position.clone();
    gigi.push({ mesh: o, arah, fdi, p: 0 });
  });

  const t0 = performance.now();
  let interaksi = reduksi || !ayun;
  let waktuPilih = 0;
  let id = 0;

  const bingkai = (t: number) => {
    id = 0;
    const kIntro = reduksi ? 1 : Math.min(1, (t - t0) / INTRO);
    const e = easeOut(kIntro);
    const detik = (t - t0) / 1000;
    const ramp = Math.min(1, Math.max(0, detik - 1));
    const sway = interaksi ? 0 : Math.sin(detik * 0.55) * 0.2 * ramp;
    grup.position.y = (1 - e) * -0.32;
    grup.scale.setScalar(0.86 + 0.14 * e);
    grup.rotation.y = (1 - e) * -0.6 + sway;
    grup.rotation.x = interaksi ? grup.rotation.x * 0.9 : Math.sin(detik * 0.4) * 0.035 * ramp;

    const pilih = terpilih();
    let bergerak = false;
    for (const g of gigi) {
      const target = g.fdi === pilih ? 1 : 0;
      g.p = reduksi ? target : g.p + (target - g.p) * 0.16;
      if (Math.abs(target - g.p) < 0.002) g.p = target;
      else bergerak = true;
      const asal = g.mesh.userData.posisiAsal as THREE.Vector3;
      g.mesh.position.copy(asal).addScaledVector(g.arah, g.p);
    }

    const sisaDenyut = reduksi || pilih === null ? 0 : Math.max(0, 1 - (t - waktuPilih) / DENYUT);
    if (pilih !== null) {
      const m = [...materi].find(([nama]) => fdiDariNama(nama) === pilih)?.[1];
      if (m) m.emissiveIntensity = 0.55 + Math.sin((t - waktuPilih) / 120) * 0.25 * sisaDenyut;
    }

    invalidate();
    const lanjut = kIntro < 1 || bergerak || sisaDenyut > 0 || (!interaksi && !document.hidden);
    if (lanjut) id = requestAnimationFrame(bingkai);
  };

  const bangun = () => {
    if (!id) id = requestAnimationFrame(bingkai);
  };
  const sentuh = () => {
    interaksi = true;
    bangun();
  };
  const terlihat = () => {
    if (!document.hidden) bangun();
  };
  kanvas.addEventListener("pointerdown", sentuh);
  kanvas.addEventListener("wheel", sentuh, { passive: true });
  document.addEventListener("visibilitychange", terlihat);
  bangun();

  return {
    pilih: () => {
      waktuPilih = performance.now();
      bangun();
    },
    hentikan: () => {
      if (id) cancelAnimationFrame(id);
      kanvas.removeEventListener("pointerdown", sentuh);
      kanvas.removeEventListener("wheel", sentuh);
      document.removeEventListener("visibilitychange", terlihat);
      for (const g of gigi) g.mesh.position.copy(g.mesh.userData.posisiAsal as THREE.Vector3);
    },
  };
}
