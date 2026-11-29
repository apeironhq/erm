const style = `
:root{color-scheme:light dark;--bg:#F4F7F7;--surface:#FFFFFF;--fg:#172526;--muted:#536568;--border:#DDE5E5;--primary:#087E80;--on:#FFFFFF;--danger:#B91C1C}
@media (prefers-color-scheme:dark){:root{--bg:#0C0E0F;--surface:#191C1D;--fg:#F0F5F5;--muted:#A0ADAE;--border:#343A3B;--primary:#65D6CC;--on:#102E2C;--danger:#FCA5A5}}
*{box-sizing:border-box}html,body{height:100%;margin:0}
body{background:var(--bg);color:var(--fg);font:14px/21px "Segoe UI",system-ui,sans-serif;display:grid;place-items:center}
.panel{width:400px;max-width:calc(100% - 32px);background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:32px;text-align:center}
h1{font-size:18px;line-height:26px;font-weight:600;margin:0 0 8px}
p{margin:0;color:var(--muted)}
.mark{font-weight:600;margin-bottom:24px}.mark span{color:var(--primary)}
.bar{height:5px;border-radius:999px;background:var(--border);overflow:hidden;margin-top:24px}
.bar i{display:block;height:100%;width:40%;background:var(--primary);border-radius:999px;animation:move 1.2s ease-in-out infinite}
@keyframes move{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}
@media (prefers-reduced-motion:reduce){.bar i{animation:none;width:100%}}
.err{color:var(--danger)}
.drag{position:fixed;top:0;left:0;right:144px;height:40px;-webkit-app-region:drag}
.actions{display:flex;gap:8px;justify-content:center;margin-top:24px}
button{font:inherit;font-weight:500;height:36px;padding:0 16px;border-radius:999px;border:1px solid var(--border);background:transparent;color:var(--fg);cursor:pointer}
button.primary{background:var(--primary);border-color:var(--primary);color:var(--on)}
button:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
`;

function escape(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function page(body: string) {
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>BrinaDental ERM</title><style>${style}</style></head><body><div class="drag"></div>${body}</body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

export function splashScreen(phase: string) {
  return page(
    `<main class="panel" role="status" aria-live="polite"><div class="mark">BrinaDental <span>ERM</span></div><h1>${escape(phase)}</h1><p>Rekam medis tersimpan secara lokal</p><div class="bar"><i></i></div></main>`,
  );
}

export function errorScreen(title: string, detail: string) {
  return page(
    `<main class="panel" role="alert"><div class="mark">BrinaDental <span>ERM</span></div><h1 class="err">${escape(title)}</h1><p>${escape(detail)}</p><div class="actions"><button onclick="window.brinadental.openLogs()">Buka folder log</button><button class="primary" autofocus onclick="window.brinadental.retry()">Coba lagi</button></div></main>`,
  );
}
