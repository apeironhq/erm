const { app, BrowserWindow, nativeImage } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const svg = fs.readFileSync(path.join(root, "resources", "icon.svg"), "utf8");
const UKURAN = [16, 24, 32, 48, 64, 128, 256];

function ico(gambar) {
  const kepala = Buffer.alloc(6);
  kepala.writeUInt16LE(0, 0);
  kepala.writeUInt16LE(1, 2);
  kepala.writeUInt16LE(gambar.length, 4);
  const entri = [];
  let offset = 6 + 16 * gambar.length;
  for (const { ukuran, png } of gambar) {
    const e = Buffer.alloc(16);
    e.writeUInt8(ukuran >= 256 ? 0 : ukuran, 0);
    e.writeUInt8(ukuran >= 256 ? 0 : ukuran, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += png.length;
    entri.push(e);
  }
  return Buffer.concat([kepala, ...entri, ...gambar.map((g) => g.png)]);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 512,
    height: 512,
    show: false,
    frame: false,
    transparent: true,
    useContentSize: true,
    webPreferences: { offscreen: true },
  });
  const html = `<html><body style="margin:0;background:transparent">${svg.replace("<svg", '<svg width="512" height="512"')}</body></html>`;
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await new Promise((r) => setTimeout(r, 300));
  const besar = await win.webContents.capturePage({ x: 0, y: 0, width: 512, height: 512 });
  const sumber = nativeImage.createFromBuffer(besar.toPNG());
  const gambar = UKURAN.map((ukuran) => ({
    ukuran,
    png: sumber.resize({ width: ukuran, height: ukuran, quality: "best" }).toPNG(),
  }));
  const keluar = path.join(root, "build");
  fs.mkdirSync(keluar, { recursive: true });
  fs.writeFileSync(path.join(keluar, "icon.png"), sumber.resize({ width: 256, height: 256, quality: "best" }).toPNG());
  fs.writeFileSync(path.join(keluar, "icon.ico"), ico(gambar));
  console.log(`ikon dibuat: ${UKURAN.join(", ")} px`);
  app.quit();
});
