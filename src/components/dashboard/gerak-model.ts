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
// Ayun saat diam dibatasi: hanya ±30 fps, hanya saat kartu terlihat dan jendela aktif,
// dan mereda setelah beberapa detik tanpa aktivitas. Tanpa batas ini halaman meminta frame
// setiap refresh monitor (±35% CPU satu inti saat dashboard dibiarkan terbuka). Frame ayun
// dijadwalkan lewat timer, bukan requestAnimationFrame beruntun, karena rAF itu sendiri yang
// membuat Chromium menyusun frame setiap refresh.
const JEDA_AYUN = 1000 / 30;
const AYUN_AKTIF = 12000;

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
  let tampak = true;
  // Jendela dianggap aktif sampai ada event blur: hasFocus() bisa false sesaat ketika jendela baru dibuka.
  let fokus = true;
  let aktifSampai = t0 + AYUN_AKTIF;
  let amp = 0;
  let jeda = 0;

  const bingkai = (t: number) => {
    id = 0;
    const kIntro = reduksi ? 1 : Math.min(1, (t - t0) / INTRO);
    const e = easeOut(kIntro);
    const detik = (t - t0) / 1000;
    const ramp = Math.min(1, Math.max(0, detik - 1));
    const ayunJalan = !interaksi && tampak && fokus && !document.hidden && t < aktifSampai;
    amp += ((ayunJalan ? 1 : 0) - amp) * 0.06;
    if (!ayunJalan && amp < 0.002) amp = 0;
    const sway = interaksi ? 0 : Math.sin(detik * 0.55) * 0.2 * ramp * amp;
    grup.position.y = (1 - e) * -0.32;
    grup.scale.setScalar(0.86 + 0.14 * e);
    grup.rotation.y = (1 - e) * -0.6 + sway;
    grup.rotation.x = interaksi ? grup.rotation.x * 0.9 : Math.sin(detik * 0.4) * 0.035 * ramp * amp;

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
    if (kIntro < 1 || bergerak || sisaDenyut > 0) id = requestAnimationFrame(bingkai);
    else if (!interaksi && (ayunJalan || amp > 0))
      jeda = window.setTimeout(() => {
        jeda = 0;
        id = requestAnimationFrame(bingkai);
      }, JEDA_AYUN);
  };

  const bangun = () => {
    if (jeda) {
      window.clearTimeout(jeda);
      jeda = 0;
    }
    if (!id) id = requestAnimationFrame(bingkai);
  };
  const sentuh = () => {
    interaksi = true;
    bangun();
  };
  // Aktivitas pengguna di jendela memperpanjang ayun; tanpa aktivitas ayun mereda.
  const aktif = () => {
    aktifSampai = performance.now() + AYUN_AKTIF;
    // Hanya memulai loop yang berhenti. Jadwal frame yang sedang berjalan (termasuk jeda 30 fps) tidak diganggu,
    // agar gerakan mouse tidak membuat model digambar ulang mengikuti laju event mouse.
    if (!id && !jeda) id = requestAnimationFrame(bingkai);
  };
  const terlihat = () => {
    if (!document.hidden) aktif();
  };
  const masukFokus = () => {
    fokus = true;
    aktif();
  };
  const keluarFokus = () => {
    fokus = false;
  };
  const pengamat =
    typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver(([e]) => {
          tampak = e?.isIntersecting ?? true;
          if (tampak) aktif();
        });
  pengamat?.observe(kanvas);
  kanvas.addEventListener("pointerdown", sentuh);
  kanvas.addEventListener("wheel", sentuh, { passive: true });
  kanvas.addEventListener("pointerenter", aktif);
  document.addEventListener("visibilitychange", terlihat);
  window.addEventListener("focus", masukFokus);
  window.addEventListener("blur", keluarFokus);
  window.addEventListener("pointermove", aktif, { passive: true });
  window.addEventListener("keydown", aktif);
  bangun();

  return {
    pilih: () => {
      waktuPilih = performance.now();
      bangun();
    },
    hentikan: () => {
      if (id) cancelAnimationFrame(id);
      if (jeda) window.clearTimeout(jeda);
      kanvas.removeEventListener("pointerdown", sentuh);
      kanvas.removeEventListener("wheel", sentuh);
      kanvas.removeEventListener("pointerenter", aktif);
      document.removeEventListener("visibilitychange", terlihat);
      window.removeEventListener("focus", masukFokus);
      window.removeEventListener("blur", keluarFokus);
      window.removeEventListener("pointermove", aktif);
      window.removeEventListener("keydown", aktif);
      pengamat?.disconnect();
      for (const g of gigi) g.mesh.position.copy(g.mesh.userData.posisiAsal as THREE.Vector3);
    },
  };
}
