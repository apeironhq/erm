export type ThemePref = "light" | "dark" | "system";
export type InternetState = "checking" | "online" | "offline";

export type AppInfo = {
  version: string;
  theme: ThemePref;
  resolvedTheme: "light" | "dark";
  sidebarCollapsed: boolean;
  internet: InternetState;
};

export type BrinaDentalBridge = {
  retry: () => Promise<void>;
  openLogs: () => Promise<string>;
  info: () => Promise<AppInfo>;
  setTheme: (pref: ThemePref) => Promise<"light" | "dark">;
  setSidebarCollapsed: (collapsed: boolean) => Promise<boolean>;
  recheckInternet: () => Promise<void>;
  onInternet: (cb: (state: InternetState) => void) => () => void;
  onSessionLocked: (cb: () => void) => () => void;
  print: () => Promise<boolean>;
  setDirty: (dirty: boolean) => Promise<void>;
  pilihFolderBackup: () => Promise<string | null>;
  pilihBerkasBackup: () => Promise<string | null>;
};

declare global {
  interface Window {
    brinadental?: BrinaDentalBridge;
  }
}
