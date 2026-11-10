import { isLiveAdapter } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import { isMotexSupplier } from "@/lib/motex";
import { isStpartsSupplier } from "@/lib/stparts";
import type { Supplier } from "@/lib/types";

/** Канал подключения для обзора / карточки. */
export type SupplierChannelKind = "api" | "file" | "stub";

export type SupplierChannelTone = "live" | "error" | "file" | "idle" | "stub" | "whitelist";

export type SupplierChannelView = {
  kind: SupplierChannelKind;
  tone: SupplierChannelTone;
  /** Короткий бейдж: live / IP whitelist / ошибка / файл / нет ключа / stub */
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

function looksIpWhitelist(message?: string) {
  return /IP|whitelist|бел(ый|ом) спис|requires permission|418.*nginx|пустой ответ nginx/i.test(
    message || "",
  );
}

function isWaitingDocsStub(supplier: Supplier) {
  // Motex без host — ждём доку; STparts на ABCP — не stub
  if (isStpartsSupplier(supplier) || supplier.adapter === "abcp") return false;
  if (isMotexSupplier(supplier) && !supplier.apiUrl.trim()) return true;
  return false;
}

function hasLiveApiSurface(supplier: Supplier) {
  if (isLiveAdapter(supplier.adapter) || supplier.source === "api") return true;
  if (isStpartsSupplier(supplier) || isMotexSupplier(supplier)) return true;
  if (/public\.api\.abcp/i.test(supplier.apiUrl || "")) return true;
  return false;
}

/** Live API канал (Росско, АвтоЕвро, ABCP/STparts, Motex…). */
export function apiChannelView(supplier: Supplier): SupplierChannelView | null {
  if (!hasLiveApiSurface(supplier)) return null;

  if (isWaitingDocsStub(supplier)) {
    return {
      kind: "stub",
      tone: "stub",
      label: "ждём доку",
      detail: "Motex/Motix: host+схема API от менеджера. Ключ можно сохранить заранее.",
    };
  }

  if (!hasApiKey(supplier)) {
    return {
      kind: "api",
      tone: "idle",
      label: "нет ключа",
      detail: "Ключ не задан — Проверить рано",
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
    if (looksIpWhitelist(supplier.lastProbeMessage)) {
      return {
        kind: "api",
        tone: "whitelist",
        label: "IP whitelist",
        detail: (supplier.lastProbeMessage || "Нужен IP у менеджера").slice(0, 140),
      };
    }
    if (/ждём|доку|stub|host/i.test(supplier.lastProbeMessage || "")) {
      return {
        kind: "stub",
        tone: "stub",
        label: "ждём доку",
        detail: (supplier.lastProbeMessage || "").slice(0, 140),
      };
    }
    return {
      kind: "api",
      tone: "error",
      label: "API ошибка",
      detail: (supplier.lastProbeMessage || supplier.lastProbeCode || "ошибка probe").slice(0, 120),
    };
  }

  // Ключ есть, probe ещё не гоняли
  if (isMotexSupplier(supplier) && !supplier.apiUrl.trim()) {
    return {
      kind: "stub",
      tone: "stub",
      label: "ждём доку",
      detail: "Ключ есть · host/схему ещё не выдали",
    };
  }
  return {
    kind: "api",
    tone: "idle",
    label: "ключ есть",
    detail: "Можно жать «Проверить» (после whitelist для ABCP)",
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
  if (file.tone !== "idle" || !api) {
    list.push(file);
  }
  return list;
}

/**
 * «Подключён» для счётчиков: probe OK или живой прайс.
 * IP whitelist / ждём доку — не online.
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
  let apiWhitelist = 0;
  let fileOk = 0;
  let online = 0;
  for (const item of active) {
    if (isSupplierOnline(item)) online += 1;
    const api = apiChannelView(item);
    if (api?.tone === "live") apiLive += 1;
    else if (api?.tone === "whitelist") apiWhitelist += 1;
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
    apiWhitelist,
    fileOk,
  };
}

export function channelToneClass(tone: SupplierChannelTone) {
  switch (tone) {
    case "live":
      return "border-emerald-400/50 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300";
    case "whitelist":
      return "border-orange-400/50 bg-orange-500/10 text-orange-900 dark:text-orange-200";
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
