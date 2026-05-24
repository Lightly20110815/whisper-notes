const { app, BrowserWindow, Menu, shell } = require("electron");
const path = require("path");
const fs = require("fs");

// Hide the default application menu — this is a journaling surface, not a tool.
Menu.setApplicationMenu(null);

const boundsFile = () => path.join(app.getPath("userData"), "window-bounds.json");

function loadBounds() {
  try {
    const raw = fs.readFileSync(boundsFile(), "utf8");
    const data = JSON.parse(raw);
    if (
      typeof data.width === "number" &&
      typeof data.height === "number" &&
      data.width >= 480 &&
      data.height >= 400
    ) {
      return data;
    }
  } catch {
    /* fall through */
  }
  return { width: 880, height: 680 };
}

function saveBounds(win) {
  try {
    if (win.isDestroyed() || win.isMinimized() || win.isFullScreen()) return;
    fs.writeFileSync(boundsFile(), JSON.stringify(win.getBounds()));
  } catch {
    /* ignore */
  }
}

function createWindow() {
  const bounds = loadBounds();

  const win = new BrowserWindow({
    ...bounds,
    minWidth: 480,
    minHeight: 400,
    backgroundColor: "#f5f0e6",
    title: "絮语 · whisper",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once("ready-to-show", () => win.show());

  win.loadFile(path.join(__dirname, "index.html"));

  // External links open in the system browser, not in-app
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  // Native context menu for editable areas (textarea, inputs).
  // The renderer's custom HTML menu handles entry list items, so we skip those here.
  win.webContents.on("context-menu", (_event, params) => {
    if (!params.isEditable && !params.selectionText) return;
    const items = [];
    if (params.isEditable) {
      items.push({ label: "撤销", role: "undo" });
      items.push({ label: "重做", role: "redo" });
      items.push({ type: "separator" });
      items.push({ label: "剪切", role: "cut", enabled: !!params.selectionText });
      items.push({ label: "复制", role: "copy", enabled: !!params.selectionText });
      items.push({ label: "粘贴", role: "paste" });
      items.push({ type: "separator" });
      items.push({ label: "全选", role: "selectAll" });
    } else {
      items.push({ label: "复制", role: "copy" });
    }
    Menu.buildFromTemplate(items).popup({ window: win });
  });

  const persist = () => saveBounds(win);
  win.on("resize", persist);
  win.on("move", persist);
  win.on("close", persist);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const wins = BrowserWindow.getAllWindows();
    if (wins.length > 0) {
      const win = wins[0];
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(createWindow);

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}
