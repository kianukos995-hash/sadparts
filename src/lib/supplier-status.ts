import { isLiveAdapter } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import type { Supplier } from "@/lib/types";

/** Канал подключения для обзора / карточки. */
export type SupplierChannelKind = "api" | "file" | "stub";

export type SupplierChannelTone = "live" | "error" | "file" | "idle" | "stub";

export type SupplierChannelView = {
  kind: SupplierChannelKind;
  tone: SupplierChannelTone;
  /** Короткий бейдж: live / ошибка / файл / нет ключа / stub */
  label: string;
  /** Одна строка для обзора */
  detail: string;
};

function hasApiKey(supplier: Supplier) {
  return Boolean(supplier.apiKey?.trim()) || Boolean(supplier.apiKey2?.trim());
}

function fileRows(supplier: Supplier) {
  return supplier.catalogCount ?? supplier.lastSyncCount ?? 0;
}

function isFileOk(supplier: Supplier) {
  const rows = fileRows(supplier);
  return rows > 0 && supplier.lastSyncStatus !== "error";
}

function isStubAdapter(supplier: Supplier) {
  const preset = (supplier.presetId || "").toLowerCase();
  return (
    preset.includes("motex") ||
    preset.includes("stpart") ||
    /motex|stpart/i.test(supplier.name) ||
    /motex|stpart/i.test(supplier.code || "")
  );
}

/** Live API канал (Росско, АвтоЕвро, Forum…). */
export function apiChannelView(supplier: Supplier): SupplierChannelView | null {
  if (!isLiveAdapter(supplier.adapter) && supplier.source !== "api") return null;
  if (isStubAdapter(supplier)) {
    return {
      kind: "stub",
      tone: "stub",
      label: "file-only",
      detail: "Ждём API-доку от менеджера",
    };
  }
  if (!hasApiKey(supplier)) {
    return {
      kind: "api",
      tone: "idle",
      label: "нет ключа",
      detail: "Ключ не задан",
    };
  }
  if (supplier.lastProbeOk === true) {
    return {
      kind: "api",
      tone: "live",
      label: "API live",
      detail: [
        supplier.lastProbeMethod || "probe OK",
        supplier.lastProbeAt ? formatDateTime(supplier.lastProbeAt) : "",
      ]
        .filter(Boolean)
        .join(" · "),
    };
  }
  if (supplier.lastProbeOk === false) {
    return {
      kind: "api",
      tone: "error",
      label: "API ошибка",
      detail: (supplier.lastProbeMessage || supplier.lastProbeCode || "ошибка probe").slice(0, 120),
    };
  }
  // Ключ есть, probe ещё не гоняли — не «офлайн из‑за 0 поз.»
  return {
    kind: "api",
    tone: "idle",
    label: "ключ есть",
    detail: "Проверку ещё не запускали",
  };
}

export function fileChannelView(supplier: Supplier): SupplierChannelView {
  if (supplier.lastSyncStatus === "error") {
    return {
      kind: "file",
      tone: "error",
      label: "файл ошибка",
      detail: (supplier.lastSyncError || "импорт упал").slice(0, 120),
    };
  }
  if (isFileOk(supplier)) {
    return {
      kind: "file",
      tone: "file",
      label: "прайс",
      detail: `${fileRows(supplier).toLocaleString("ru-RU")} поз.${
        supplier.lastSyncAt ? ` · ${formatDateTime(supplier.lastSyncAt)}` : ""
      }`,
    };
  }
  return {
    kind: "file",
    tone: "idle",
    label: "нет прайса",
    detail: "Файл не загружали",
  };
}

/** Сводка каналов для карточки/обзора. */
export function supplierChannels(supplier: Supplier): SupplierChannelView[] {
  const list: SupplierChannelView[] = [];
  const api = apiChannelView(supplier);
  if (api) list.push(api);
  const file = fileChannelView(supplier);
  // Всегда показываем файл, если есть данные/ошибка; иначе — если нет API-канала
  if (file.tone !== "idle" || !api) {
    list.push(file);
  }
  return list;
}

/**
 * «Подключён» для счётчиков: probe OK или живой прайс.
 * 0 поз. у API с ключом ≠ офлайн.
 */
export function isSupplierOnline(supplier: Supplier) {
  if (!supplier.active) return false;
  if (supplier.lastProbeOk === true) return true;
  if (isFileOk(supplier)) return true;
  return false;
}

export function onlineStats(suppliers: Supplier[]) {
  const active = suppliers.filter((item) => item.active);
  let apiLive = 0;
  let apiError = 0;
  let apiIdle = 0;
  let fileOk = 0;
  let online = 0;
  for (const item of active) {
    if (isSupplierOnline(item)) online += 1;
    const api = apiChannelView(item);
    if (api?.tone === "live") apiLive += 1;
    else if (api?.tone === "error") apiError += 1;
    else if (api && (api.tone === "idle" || api.tone === "stub")) apiIdle += 1;
    if (fileChannelView(item).tone === "file") fileOk += 1;
  }
  return {
    total: active.length,
    online,
    offline: Math.max(0, active.length - online),
    apiLive,
    apiError,
    apiIdle,
    fileOk,
  };
}

export function channelToneClass(tone: SupplierChannelTone) {
  switch (tone) {
    case "live":
      return "border-emerald-400/50 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300";
    case "error":
      return "border-red-400/50 bg-red-500/10 text-red-800 dark:text-red-300";
    case "file":
      return "border-sky-400/50 bg-sky-500/10 text-sky-900 dark:text-sky-300";
    case "stub":
      return "border-amber-400/50 bg-amber-500/10 text-amber-900 dark:text-amber-200";
    default:
      return "border-border bg-muted text-muted-foreground";
  }
}
