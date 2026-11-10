const { app, BrowserWindow, Menu, shell } = require("electron");
const { spawn } = require("node:child_process");
const { createConnection } = require("node:net");
const fs = require("node:fs");
const path = require("node:path");

// Packaged/desktop always binds fixed localhost port unless SADPARTS_PORT is set.
// Do not inherit ambient PORT from the parent shell (breaks health checks / shortcuts).
const PORT = Number.parseInt(process.env.SADPARTS_PORT || "888", 10);
const HOST = "127.0.0.1";
const URL = `http://${HOST}:${PORT}`;

/** @type {import('node:child_process').ChildProcess | null} */
let serverProcess = null;
/** @type {BrowserWindow | null} */
let mainWindow = null;
let shuttingDown = false;

function isPackaged() {
  return app.isPackaged;
}

function projectRoot() {
  // Dev: repo root. Packaged: extraResources/standalone
  if (isPackaged()) {
    return path.join(process.resourcesPath, "standalone");
  }
  return path.resolve(__dirname, "..");
}

function userDataDir() {
  const dir = path.join(app.getPath("userData"), "data");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function userDataDbPath() {
  return path.join(userDataDir(), "sadparts.db");
}

function ensureDatabase() {
  const target = userDataDbPath();
  if (fs.existsSync(target)) return target;

  const root = projectRoot();
  const candidates = [
    path.join(root, "prisma", "dev.db"),
    path.join(root, "dev.db"),
  ];
  for (const src of candidates) {
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, target);
      return target;
    }
  }
  // Empty SQLite file is fine; Prisma will use schema via client. Create placeholder.
  fs.writeFileSync(target, "");
  return target;
}

function waitForPort(timeoutMs = 120_000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tryOnce = () => {
      const socket = createConnection({ host: HOST, port: PORT }, () => {
        socket.end();
        resolve(true);
      });
      socket.on("error", () => {
        if (Date.now() - started > timeoutMs) {
          reject(new Error(`Сервер не поднялся на ${URL}`));
          return;
        }
        setTimeout(tryOnce, 400);
      });
    };
    tryOnce();
  });
}

function isPortOpen() {
  return new Promise((resolve) => {
    const socket = createConnection({ host: HOST, port: PORT }, () => {
      socket.end();
      resolve(true);
    });
    socket.on("error", () => resolve(false));
  });
}

function resolveServerEntry(root) {
  const packagedCandidates = [
    path.join(root, "server.js"),
    path.join(root, "scripts", "start.mjs"),
  ];
  for (const candidate of packagedCandidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  // Dev / non-standalone: next binary
  const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
  if (fs.existsSync(nextBin)) return { type: "next", path: nextBin };
  return null;
}

function startServer() {
  const root = projectRoot();
  const dbFile = ensureDatabase();
  // Prisma SQLite URLs: absolute path with forward slashes
  const databaseUrl = `file:${dbFile.replace(/\\/g, "/")}`;

  const dataDir = userDataDir();
  const env = {
    ...process.env,
    PORT: String(PORT),
    HOST,
    HOSTNAME: HOST,
    DATABASE_URL: databaseUrl,
    // JSON store / auth / catalogs — not Program Files cwd
    SADPARTS_DATA: dataDir,
    NODE_ENV: "production",
    ELECTRON_RUN_AS_NODE: "1",
  };
  // Packaged Electron rejects most NODE_OPTIONS; strip so the Next child can boot.
  delete env.NODE_OPTIONS;

  const entry = resolveServerEntry(root);
  if (!entry) {
    throw new Error(`Не найден server.js / next в ${root}`);
  }

  /** @type {string[]} */
  let args;
  if (typeof entry === "object" && entry.type === "next") {
    args = [entry.path, "start", "--hostname", HOST, "--port", String(PORT)];
  } else {
    args = [entry];
  }

  serverProcess = spawn(process.execPath, args, {
    cwd: root,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });

  serverProcess.stdout?.on("data", (buf) => {
    process.stdout.write(`[sadparts] ${buf}`);
  });
  serverProcess.stderr?.on("data", (buf) => {
    process.stderr.write(`[sadparts] ${buf}`);
  });
  serverProcess.on("exit", (code, signal) => {
    serverProcess = null;
    if (!shuttingDown && code && code !== 0) {
      console.error(`Сервер завершился: code=${code} signal=${signal}`);
    }
  });
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: "SadParts",
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  // ПКМ: Вырезать / Копировать / Вставить (в Electron нет системного edit-меню по умолчанию).
  mainWindow.webContents.on("context-menu", (_event, params) => {
    const { editFlags, isEditable, selectionText } = params;
    if (!isEditable && !selectionText) return;
    /** @type {Electron.MenuItemConstructorOptions[]} */
    const items = [];
    if (isEditable && editFlags.canCut) items.push({ role: "cut", label: "Вырезать" });
    if ((isEditable && editFlags.canCopy) || Boolean(selectionText)) {
      items.push({ role: "copy", label: "Копировать" });
    }
    if (isEditable && editFlags.canPaste) items.push({ role: "paste", label: "Вставить" });
    if (isEditable && editFlags.canSelectAll) {
      if (items.length) items.push({ type: "separator" });
      items.push({ role: "selectAll", label: "Выделить всё" });
    }
    if (!items.length || !mainWindow) return;
    Menu.buildFromTemplate(items).popup({ window: mainWindow });
  });

  await mainWindow.loadURL(URL);

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function stopServer() {
  shuttingDown = true;
  if (!serverProcess) return;
  try {
    if (process.platform === "win32") {
      spawn("taskkill", ["/pid", String(serverProcess.pid), "/f", "/t"], {
        stdio: "ignore",
      });
    } else {
      serverProcess.kill("SIGTERM");
    }
  } catch {
    // ignore
  }
  serverProcess = null;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      const up = await isPortOpen();
      if (!up) {
        startServer();
        await waitForPort();
      }
      await createWindow();
    } catch (err) {
      console.error(err);
      app.quit();
    }
  });

  app.on("window-all-closed", () => {
    stopServer();
    app.quit();
  });

  app.on("before-quit", () => {
    stopServer();
  });
}
