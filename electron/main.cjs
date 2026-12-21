const path = require("node:path");
const { app, BrowserWindow, ipcMain, session } = require("electron");

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 1280,
    minHeight: 720,
    backgroundColor: "#231710",
    autoHideMenuBar: true,
    title: "뇌섹 아레나 | Brain Arena",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Auto-grant microphone permission for built-in voice chat on desktop
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === "media") {
      callback(true);
      return;
    }
    callback(false);
  });

  // Borderless Fullscreen toggle via Alt+Enter (standard Steam PC convention)
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type === "keyDown" && input.alt && input.key === "Enter") {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  const devUrl = process.env.BRAIN_ARENA_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, "..", "dist", "client", "index.html"));
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

ipcMain.handle("desktop:quit", () => {
  app.quit();
});

ipcMain.handle("desktop:toggleFullscreen", () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle("desktop:getEntitlement", () => {
  // Placeholder hook for steamworks.js (AppID ownership / Friend's Pass DLC verification)
  return {
    isSteamDesktop: true,
    isOwner: true,
    steamName: process.env.STEAM_PERSONA_NAME || undefined,
  };
});

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
