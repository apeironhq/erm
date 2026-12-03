import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";

type Internet = "checking" | "online" | "offline";

contextBridge.exposeInMainWorld("brinadental", {
  retry: () => ipcRenderer.invoke("app:retry"),
  openLogs: () => ipcRenderer.invoke("app:open-logs"),
  perbaruiVersi: () => ipcRenderer.invoke("app:perbarui-versi"),
  info: () => ipcRenderer.invoke("app:info"),
  setTheme: (pref: "light" | "dark" | "system") => ipcRenderer.invoke("prefs:theme", pref),
  setSidebarCollapsed: (collapsed: boolean) => ipcRenderer.invoke("prefs:sidebar", collapsed),
  recheckInternet: () => ipcRenderer.invoke("status:recheck"),
  onInternet: (cb: (state: Internet) => void) => {
    const handler = (_e: IpcRendererEvent, state: Internet) => cb(state);
    ipcRenderer.on("status:internet", handler);
    return () => {
      ipcRenderer.removeListener("status:internet", handler);
    };
  },
  onSessionLocked: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on("session:locked", handler);
    return () => {
      ipcRenderer.removeListener("session:locked", handler);
    };
  },
  print: () => ipcRenderer.invoke("app:print"),
  dokumen: {
    buat: (jalur: string, nama: string) => ipcRenderer.invoke("dokumen:buat", jalur, nama),
    cetak: (
      id: string,
      opsi?: { pakaiPengaturan?: boolean; perangkat?: string | null; salinan?: number; langsung?: boolean },
    ) => ipcRenderer.invoke("dokumen:cetak", id, opsi),
    cetakLangsung: (jalur: string, nama: string) => ipcRenderer.invoke("dokumen:cetak-langsung", jalur, nama),
    simpan: (id: string) => ipcRenderer.invoke("dokumen:simpan", id),
    tutup: (id: string) => ipcRenderer.invoke("dokumen:tutup", id),
    bukaFolder: (berkas: string) => ipcRenderer.invoke("dokumen:buka-folder", berkas),
  },
  ekspor: {
    simpan: (token: string, nama: string) => ipcRenderer.invoke("ekspor:simpan", token, nama),
    bukaFolder: (berkas: string) => ipcRenderer.invoke("ekspor:buka-folder", berkas),
  },
  setDirty: (dirty: boolean) => ipcRenderer.invoke("guard:dirty", dirty),
  pilihFolderBackup: () => ipcRenderer.invoke("backup:pilih-folder"),
  pilihBerkasBackup: () => ipcRenderer.invoke("backup:pilih-berkas"),
  printer: {
    daftar: () => ipcRenderer.invoke("printer:daftar"),
    pengaturan: () => ipcRenderer.invoke("printer:pengaturan"),
    simpan: (nilai: unknown) => ipcRenderer.invoke("printer:simpan", nilai),
    tes: (nilai: unknown) => ipcRenderer.invoke("printer:tes", nilai),
  },
  pembaruan: {
    status: () => ipcRenderer.invoke("update:status"),
    periksa: () => ipcRenderer.invoke("update:check"),
    unduh: () => ipcRenderer.invoke("update:download"),
    siapkan: () => ipcRenderer.invoke("update:prepare"),
    pasang: () => ipcRenderer.invoke("update:install"),
    nanti: () => ipcRenderer.invoke("update:later"),
    pantau: (cb: (s: unknown) => void) => {
      const handler = (_e: IpcRendererEvent, s: unknown) => cb(s);
      ipcRenderer.on("update:status", handler);
      return () => {
        ipcRenderer.removeListener("update:status", handler);
      };
    },
  },
});
