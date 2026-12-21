const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("brainArenaDesktop", {
  quitApp: () => ipcRenderer.invoke("desktop:quit"),
  toggleFullscreen: () => ipcRenderer.invoke("desktop:toggleFullscreen"),
  getEntitlement: () => ipcRenderer.invoke("desktop:getEntitlement"),
  // steamP2P hook will be bound here once steamworks.js SDR P2P Listen Server is linked
  steamP2P: null,
});
