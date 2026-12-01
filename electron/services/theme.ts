import { nativeTheme, type BrowserWindow } from "electron";
import { readConfig, updateConfig, type ThemePref } from "./config";

export const TITLE_BAR_HEIGHT = 39;

const palette = {
  light: { frame: "#DFE6EB", bar: "#EFF3F5", symbol: "#0D1F22" },
  dark: { frame: "#091012", bar: "#0F181A", symbol: "#ECF4F4" },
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
    backgroundColor: c.frame,
    titleBarOverlay: { color: c.bar, symbolColor: c.symbol, height: TITLE_BAR_HEIGHT },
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
