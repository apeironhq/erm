import { nativeTheme, type BrowserWindow } from "electron";
import { readConfig, updateConfig, type ThemePref } from "./config";

export const TITLE_BAR_HEIGHT = 39;

const palette = {
  light: { background: "#F4F7F7", surface: "#FFFFFF", symbol: "#172526" },
  dark: { background: "#0C0E0F", surface: "#191C1D", symbol: "#F0F5F5" },
} as const;

export function resolvedTheme(): "light" | "dark" {
  return nativeTheme.shouldUseDarkColors ? "dark" : "light";
}

export function initTheme() {
  nativeTheme.themeSource = readConfig().theme;
}

export function windowColors() {
  const c = palette[resolvedTheme()];
  return {
    backgroundColor: c.background,
    titleBarOverlay: { color: c.surface, symbolColor: c.symbol, height: TITLE_BAR_HEIGHT },
  };
}

export function applyWindowColors(win: BrowserWindow) {
  const { backgroundColor, titleBarOverlay } = windowColors();
  win.setBackgroundColor(backgroundColor);
  win.setTitleBarOverlay(titleBarOverlay);
}

export function setThemePref(pref: ThemePref) {
  updateConfig({ theme: pref });
  nativeTheme.themeSource = pref;
  return resolvedTheme();
}
