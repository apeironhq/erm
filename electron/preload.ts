import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("brinadental", {
  retry: () => ipcRenderer.invoke("app:retry"),
  openLogs: () => ipcRenderer.invoke("app:open-logs"),
});
