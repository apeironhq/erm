import { screen, type BrowserWindow, type Rectangle } from "electron";
import { readConfig, updateConfig } from "./config";

const DEFAULT = { width: 1280, height: 800 };
const MIN = { width: 900, height: 560 };

function intersects(a: Rectangle, b: Rectangle) {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w >= 120 && h >= 80;
}

export function minimumSize() {
  const area = screen.getPrimaryDisplay().workAreaSize;
  return { width: Math.min(MIN.width, area.width), height: Math.min(MIN.height, area.height) };
}

export function initialBounds(): { bounds: Partial<Rectangle>; maximized: boolean } {
  const saved = readConfig().window;
  const area = screen.getPrimaryDisplay().workArea;
  const fallback = {
    width: Math.min(DEFAULT.width, area.width),
    height: Math.min(DEFAULT.height, area.height),
  };
  if (!saved) return { bounds: fallback, maximized: false };
  const rect = { x: saved.x, y: saved.y, width: saved.width, height: saved.height };
  const visible = screen.getAllDisplays().some((d) => intersects(rect, d.workArea));
  if (!visible) return { bounds: fallback, maximized: saved.maximized };
  const display = screen.getDisplayMatching(rect).workArea;
  return {
    bounds: { ...rect, width: Math.min(rect.width, display.width), height: Math.min(rect.height, display.height) },
    maximized: saved.maximized,
  };
}

export function trackWindowState(win: BrowserWindow) {
  let timer: NodeJS.Timeout | null = null;
  const save = () => {
    if (win.isDestroyed() || win.isMinimized()) return;
    const maximized = win.isMaximized();
    const prev = readConfig().window;
    const b =
      maximized && prev ? { x: prev.x, y: prev.y, width: prev.width, height: prev.height } : win.getNormalBounds();
    updateConfig({ window: { ...b, maximized } });
  };
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(save, 400);
  };
  win.on("resize", schedule);
  win.on("move", schedule);
  win.on("maximize", schedule);
  win.on("unmaximize", schedule);
  win.on("close", () => {
    if (timer) clearTimeout(timer);
    save();
  });
}
