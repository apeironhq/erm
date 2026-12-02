import { app } from "electron";
import fontLatin from "../public/fonts/plus-jakarta-sans-latin-wght-normal.woff2";

const style = `
@font-face{font-family:"Plus Jakarta Sans";font-style:normal;font-weight:200 800;font-display:block;src:url(data:font/woff2;base64,${fontLatin}) format("woff2")}
:root{color-scheme:light dark;--bg:#DFE6EB;--fg:#0D1F22;--muted:#526266;--track:rgba(8,126,128,.14);--line:rgba(13,31,34,.08);--primary:#087E80;--on:#FFFFFF;--danger:#B91C1C;--w1:rgba(20,184,166,.4);--w2:rgba(56,189,248,.28);--w3:rgba(94,234,212,.3);--w4:rgba(14,116,144,.18);--ease:cubic-bezier(.2,.75,.25,1)}
@media (prefers-color-scheme:dark){:root{--bg:#091012;--fg:#ECF4F4;--muted:#93A6A8;--track:rgba(101,214,204,.16);--line:rgba(236,244,244,.08);--primary:#65D6CC;--on:#062624;--danger:#FCA5A5;--w1:rgba(45,212,191,.2);--w2:rgba(14,165,233,.13);--w3:rgba(45,212,191,.1);--w4:rgba(20,184,166,.08)}}
*{box-sizing:border-box}html,body{height:100%;margin:0}
body{background-color:var(--bg);background-image:radial-gradient(900px 640px at -6% -10%,var(--w1),transparent 62%),radial-gradient(760px 560px at 104% 108%,var(--w2),transparent 62%),radial-gradient(640px 460px at 62% -8%,var(--w3),transparent 62%),radial-gradient(520px 520px at 18% 92%,var(--w4),transparent 64%);color:var(--fg);font:14px/20px "Plus Jakarta Sans","Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased;display:grid;grid-template-rows:1fr auto;overflow:hidden}
.drag{position:fixed;top:0;left:0;right:144px;height:40px;-webkit-app-region:drag}
main{align-self:center;justify-self:center;width:360px;max-width:calc(100% - 48px);display:flex;flex-direction:column;align-items:center;text-align:center;margin-top:-32px}
.logo{width:64px;height:64px;border-radius:18px;background:var(--primary);color:var(--on);display:grid;place-items:center}
.logo svg{width:32px;height:32px}
.mark{margin-top:20px;font-size:24px;line-height:32px;font-weight:600;letter-spacing:-.02em}
.sub{margin-top:4px;color:var(--muted);font-size:13px}
.progres{width:100%;margin-top:48px;text-align:left}
.fase{display:flex;align-items:baseline;justify-content:space-between;gap:16px;font-size:13px}
.fase span:first-child{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pct{color:var(--muted);font-variant-numeric:tabular-nums}
.bar{margin-top:12px;height:4px;border-radius:2px;background:var(--track);overflow:hidden}
.bar i{display:block;height:100%;width:100%;background:var(--primary);border-radius:2px;transform-origin:left;transform:scaleX(var(--to));animation:isi .8s var(--ease) both}
.steps{display:flex;justify-content:space-between;margin-top:16px;font-size:12px;line-height:16px;color:var(--muted)}
.step{display:flex;align-items:center;gap:6px;white-space:nowrap;transition:color .3s}
.step.now{color:var(--fg);font-weight:500}
.dot{position:relative;width:14px;height:14px;border-radius:7px;border:1.5px solid var(--track);display:grid;place-items:center}
.step.done .dot{background:var(--primary);border-color:var(--primary);color:var(--on)}
.step.now .dot::after{content:"";position:absolute;inset:-1.5px;border-radius:50%;border:1.5px solid transparent;border-top-color:var(--primary);animation:putar .9s linear infinite}
.dot svg{width:9px;height:9px}.dot path{stroke-dasharray:1;animation:centang .4s var(--ease) both}
footer{display:flex;justify-content:space-between;gap:16px;padding:0 24px 20px;font-size:12px;color:var(--muted)}
footer span:last-child{font-variant-numeric:tabular-nums}
.intro .logo{animation:masuk .5s var(--ease) both}
.intro .logo path{stroke-dasharray:1;animation:gambar 1.1s .15s var(--ease) both}
.intro .mark{animation:naik .5s .35s var(--ease) both}
.intro .sub{animation:naik .5s .45s var(--ease) both}
.intro .progres,.intro .aksi{animation:naik .5s .6s var(--ease) both}
.intro~footer{animation:muncul .5s .7s var(--ease) both}
h1{margin:40px 0 0;font-size:16px;line-height:24px;font-weight:600;color:var(--danger)}
h1.netral{color:var(--fg)}
.detail{margin:8px 0 0;color:var(--muted);font-size:13px}
.aksi{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:24px}
button{font:inherit;font-weight:500;height:40px;padding:0 20px;white-space:nowrap;border-radius:20px;border:1px solid var(--line);background:transparent;color:var(--fg);cursor:pointer;transition:background-color .15s,border-color .15s}
button:hover{border-color:var(--track)}
button.primary{background:var(--primary);border-color:var(--primary);color:var(--on)}
button:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
@keyframes masuk{from{opacity:0;transform:scale(.94)}to{opacity:1;transform:none}}
@keyframes gambar{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes naik{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes muncul{from{opacity:0}to{opacity:1}}
@keyframes isi{from{transform:scaleX(var(--from))}to{transform:scaleX(var(--to))}}
@keyframes centang{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes putar{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){*,*::after{animation:none!important;transition:none!important}}
`;

const TAHAP: { cocok: RegExp; langkah: number; persen: number }[] = [
  { cocok: /database lokal/i, langkah: 0, persen: 22 },
  { cocok: /memulihkan/i, langkah: 1, persen: 50 },
  { cocok: /struktur data/i, langkah: 1, persen: 48 },
  { cocok: /mencadangkan/i, langkah: 1, persen: 62 },
  { cocok: /menyiapkan data/i, langkah: 2, persen: 82 },
  { cocok: /membuka aplikasi/i, langkah: 2, persen: 94 },
];

const LANGKAH = ["Inisialisasi", "Database", "Membuka aplikasi"];

const GIGI =
  "M7.2 3C5 3 3.2 4.8 3.2 7.1c0 2.2.8 3.9 1.5 6 .6 1.7.9 3.5 1.2 5.3.2 1.4.7 2.6 1.8 2.6 1.2 0 1.6-1.3 1.9-2.8l.4-2.3c.2-1 .9-1.6 2-1.6s1.8.6 2 1.6l.4 2.3c.3 1.5.7 2.8 1.9 2.8 1.1 0 1.6-1.2 1.8-2.6.3-1.8.6-3.6 1.2-5.3.7-2.1 1.5-3.8 1.5-6C20.8 4.8 19 3 16.8 3c-1.7 0-2.8.9-4.8.9S8.9 3 7.2 3Z";

let sudahIntro = false;
let persenTerakhir = 0;

function escape(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function page(body: string) {
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>BrinaDental ERM</title><style>${style}</style></head><body><div class="drag"></div>${body}<footer><span>Data tersimpan di komputer ini</span><span>Versi ${escape(app.getVersion())}</span></footer></body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function kepala() {
  return `<div class="logo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${GIGI}" pathLength="1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg></div><div class="mark">BrinaDental ERM</div><p class="sub">Rekam medis elektronik praktik dokter gigi</p>`;
}

function kelasIntro() {
  const intro = !sudahIntro;
  sudahIntro = true;
  return intro ? "intro" : "";
}

export function splashScreen(phase: string) {
  const t = TAHAP.find((x) => x.cocok.test(phase)) ?? { langkah: 0, persen: 10 };
  const dari = Math.min(persenTerakhir, t.persen);
  persenTerakhir = t.persen;
  const langkah = LANGKAH.map((nama, i) => {
    const kelas = i < t.langkah ? "done" : i === t.langkah ? "now" : "";
    const centang =
      i < t.langkah
        ? `<svg viewBox="0 0 24 24"><path d="M5.5 12.5l4.2 4.2L18.5 7.8" pathLength="1" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`
        : "";
    return `<span class="step ${kelas}"><span class="dot">${centang}</span>${nama}</span>`;
  }).join("");
  return page(
    `<main class="${kelasIntro()}" role="status" aria-live="polite">${kepala()}<div class="progres"><div class="fase"><span>${escape(phase)}</span><span class="pct">${t.persen}%</span></div><div class="bar"><i style="--from:${dari / 100};--to:${t.persen / 100}"></i></div><div class="steps">${langkah}</div></div></main>`,
  );
}

export function errorScreen(title: string, detail: string, opsi: { perbarui?: boolean } = {}) {
  // Tanpa autofocus: cincin fokus keyboard tidak muncul sendiri saat layar dibuka dengan mouse.
  const tombol = opsi.perbarui
    ? `<button onclick="window.brinadental.openLogs()">Buka folder log</button><button onclick="window.brinadental.retry()">Coba lagi</button><button class="primary" onclick="window.brinadental.perbaruiVersi()">Periksa pembaruan</button>`
    : `<button onclick="window.brinadental.openLogs()">Buka folder log</button><button class="primary" onclick="window.brinadental.retry()">Coba lagi</button>`;
  return page(
    `<main class="${kelasIntro()}" role="alert">${kepala()}<h1>${escape(title)}</h1><p class="detail">${escape(detail)}</p><div class="aksi">${tombol}</div></main>`,
  );
}

/** Layar keterangan tanpa tombol, misalnya saat memeriksa atau mengunduh pembaruan. */
export function pesanScreen(title: string, detail: string) {
  return page(
    `<main role="status" aria-live="polite">${kepala()}<h1 class="netral">${escape(title)}</h1><p class="detail">${escape(detail)}</p></main>`,
  );
}
