import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";

type Internet = "checking" | "online" | "offline";

contextBridge.exposeInMainWorld("brinadental", {
  retry: () => ipcRenderer.invoke("app:retry"),
  openLogs: () => ipcRenderer.invoke("app:open-logs"),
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
});
