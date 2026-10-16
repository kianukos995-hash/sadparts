#!/usr/bin/env node
import { spawn } from "node:child_process";
import { createConnection } from "node:net";
import { existsSync } from "node:fs";
import path from "node:path";

const PORT = Number.parseInt(process.env.PORT || "888", 10);
const URL = `http://127.0.0.1:${PORT}`;
const ROOT = path.resolve(import.meta.dirname, "..");

function waitForPort(timeoutMs = 60_000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tryOnce = () => {
      const socket = createConnection({ host: "127.0.0.1", port: PORT }, () => {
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

function isUp() {
  return new Promise((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port: PORT }, () => {
      socket.end();
      resolve(true);
    });
    socket.on("error", () => resolve(false));
  });
}

function getChromePath() {
  // Пользователь может указать свой путь через переменную окружения
  if (process.env.CHROME_PATH) {
    return [process.env.CHROME_PATH];
  }

  const candidates = [];
  if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "google-chrome",
      "chromium",
      "brave-browser",
      "microsoft-edge"
    );
  } else if (process.platform === "win32") {
    // Проверяем стандартные пути установки Chrome
    const programFiles = process.env.PROGRAMFILES || "C:\\Program Files";
    const programFilesX86 = process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)";
    const localAppData = process.env.LOCALAPPDATA || "";

    candidates.push(
      `${programFiles}\\Google\\Chrome\\Application\\chrome.exe`,
      `${programFilesX86}\\Google\\Chrome\\Application\\chrome.exe`,
      `${localAppData}\\Google\\Chrome\\Application\\chrome.exe`,
      // Проверяем альтернативные браузеры
      `${programFiles}\\Microsoft\\Edge\\Application\\msedge.exe`,
      `${programFilesX86}\\Microsoft\\Edge\\Application\\msedge.exe`,
      `${localAppData}\\Microsoft\\Edge\\Application\\msedge.exe`,
      `${programFiles}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`,
      `${programFilesX86}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`,
      `${localAppData}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`,
      "chrome",
      "msedge",
      "brave",
      "chromium"
    );
  } else {
    // Linux
    candidates.push(
      "google-chrome",
      "chromium",
      "chromium-browser",
      "brave-browser",
      "microsoft-edge"
    );
  }
  return candidates;
}

function chromeCandidates() {
  return getChromePath().filter(item => item && typeof item === "string");
}

function openApp() {
  const listed = chromeCandidates().filter((item) => item && (item.includes("/") || item.includes("\\")) ? existsSync(item) : true);
  const args = [`--app=${URL}`, `--user-data-dir=${path.join(ROOT, ".sadparts-chrome")}`, "--new-window"];

  for (const bin of listed) {
    try {
      const child = spawn(bin, args, { detached: true, stdio: "ignore" });
      child.unref();
      console.log(`✅ Успешно запущен браузер: ${bin}`);
      return;
    } catch (error) {
      console.log(`⚠️ Не удалось запустить ${bin}: ${error.message}`);
    }
  }

  // Если ни один из известных браузеров не сработал, пытаемся открыть через системный браузер
  console.log("⚠️ Стандартные браузеры не найдены, пробуем открыть через системный браузер...");
  try {
    if (process.platform === "win32") {
      spawn("cmd", ["/c", "start", "", URL], { detached: true, stdio: "ignore" }).unref();
      console.log("✅ Открыто через системную команду start");
      return;
    } else if (process.platform === "darwin") {
      spawn("open", [URL], { detached: true, stdio: "ignore" }).unref();
      console.log("✅ Открыто через macOS open");
      return;
    } else {
      spawn("xdg-open", [URL], { detached: true, stdio: "ignore" }).unref();
      console.log("✅ Открыто через xdg-open");
      return;
    }
  } catch (error) {
    console.log(`❌ Не удалось открыть через системный браузер: ${error.message}`);
  }

  // Последняя попытка - сообщаем пользователю, что нужно установить браузер
  console.log(`❌ Не удалось автоматически открыть браузер. Пожалуйста, установите Google Chrome, Microsoft Edge или другой современный браузер и убедитесь, что он доступен в PATH.`);
  console.log(`🔗 Вы можете вручную открыть: ${URL}`);
}

const already = await isUp();
if (!already) {
  const cmd = existsSync(path.join(ROOT, ".next")) ? "start" : "dev";
  console.log(`Запускаем сервер в режиме ${cmd}...`);
  const child = spawn(process.platform === "win32" ? "npm.cmd" : "npm", ["run", cmd], {
    cwd: ROOT,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, NODE_OPTIONS: "--max-old-space-size=4096" },
  });
  child.on("error", (error) => {
    console.error(`Ошибка запуска npm: ${error.message}`);
    process.exit(1);
  });
  await waitForPort();
}

openApp();
console.log(`✅ SadParts Prices — десктопное окно приложения: ${URL}`);
