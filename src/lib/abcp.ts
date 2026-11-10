import { createHash } from "node:crypto";
import { offerKey, normalizeSku } from "@/lib/format";
import { searchCatalog } from "@/lib/file-catalog";
import { resolveSafeUrl } from "@/lib/safe-fetch";
import { captureSupplierResponse, classifyFetchError } from "@/lib/supplier-debug-log";
import type { Offer, Supplier } from "@/lib/types";

const TIMEOUT_MS = 25_000;

function asArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === "object") return [value as T];
  return [];
}

function num(value: unknown, fallback = 0) {
  const n = typeof value === "number" ? value : Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
}

function str(value: unknown) {
  if (value == null) return "";
  return String(value).trim();
}

export function abcpMd5(password: string) {
  const value = password.trim();
  if (/^[a-f0-9]{32}$/i.test(value)) return value.toLowerCase();
  return createHash("md5").update(value, "utf8").digest("hex");
}

export function isAbcpSupplier(supplier: Supplier) {
  return (
    supplier.adapter === "abcp" ||
    supplier.apiKind === "abcp-json" ||
    supplier.presetId === "abcp" ||
    /abcp|public\.api\.abcp/i.test(`${supplier.name} ${supplier.code} ${supplier.apiUrl}`)
  );
}

export function normalizeAbcpBaseUrl(base?: string) {
  let root = (base || "").trim().replace(/\/+$/, "");
  if (!root) return "";
  root = root.replace(/^http:\/\//i, "https://");
  root = root.replace(/\/search\/articles\/?$/i, "");
  return root.replace(/\/+$/, "");
}

async function abcpGet(
  path: string,
  login: string,
  passwordOrHash: string,
  params: Record<string, string>,
  baseUrl: string,
  supplierId?: string,
) {
  const host = normalizeAbcpBaseUrl(baseUrl);
  if (!host) throw new Error("Для ABCP укажите host сайта (например https://demo.public.api.abcp.ru)");
  if (!login.trim() || !passwordOrHash.trim()) {
    throw new Error("Для ABCP нужны userlogin и пароль (MD5 считается автоматически)");
  }
  const psw = abcpMd5(passwordOrHash);
  const origin = new URL(host);
  const target = await resolveSafeUrl(`${host}${path.startsWith("/") ? path : `/${path}`}`, origin);
  target.searchParams.set("userlogin", login.trim());
  target.searchParams.set("userpsw", psw);
  for (const [key, value] of Object.entries(params)) {
    if (value) target.searchParams.set(key, value);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(target, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    const text = await response.text();
    await captureSupplierResponse({
      supplierId,
      label: `abcp ${path} response`,
      kind: "json",
      body: text,
      secrets: [login, passwordOrHash, psw],
      meta: {
        url: target.toString().replace(psw, "***").replace(login, "***"),
        status: response.status,
        ok: response.ok,
      },
    });
    if (!response.ok) {
      throw new Error(`ABCP ${path} ответил ${response.status}`);
    }
    let json: unknown;
    try {
      json = JSON.parse(text) as unknown;
    } catch {
      throw new Error(`ABCP ${path}: ответ не JSON`);
    }
    if (json && typeof json === "object" && !Array.isArray(json)) {
      const err = json as { errorCode?: number | string; errorMessage?: string; message?: string };
      if (err.errorCode != null) {
        throw new Error(str(err.errorMessage || err.message) || `ABCP errorCode ${err.errorCode}`);
      }
    }
    return json;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Timeout: ABCP не ответил вовремя");
    }
    const classified = classifyFetchError(error);
    if (classified.code === "offline" || classified.code === "timeout" || classified.code === "auth") {
      throw new Error(classified.message);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export function abcpRowsToOffers(supplier: Supplier, rows: Record<string, unknown>[]): Offer[] {
  const now = new Date().toISOString();
  return rows
    .map((row) => {
      const sku = str(row.numberFix ?? row.number ?? row.articleCode ?? row.code).replace(/\s+/g, "");
      if (!sku) return null;
      const itemKey = str(row.itemKey ?? row.item_key ?? row.id);
      return {
        id: offerKey(supplier.id, sku, itemKey || str(row.distributorId ?? row.supplierCode) || "abcp"),
        supplierId: supplier.id,
        sku,
        brand: str(row.brand ?? row.brandName) || "—",
        name: str(row.description ?? row.name) || sku,
        displayName: "",
        oem: normalizeSku(sku),
        crossOems: [],
        category: "Расходники",
        price: num(row.price),
        currency: str(row.currency) || "RUB",
        stock: num(row.availability ?? row.avail ?? row.quantity ?? row.stock),
        warehouse: str(row.supplierDescription ?? row.supplierCode ?? row.distributorName) || "ABCP",
        multiplicity: Math.max(1, num(row.packing ?? row.packaging, 1) || 1),
        deliveryDays: Math.max(
          0,
          Math.round(num(row.deliveryPeriod ?? row.deliveryDays ?? row.deadline, supplier.deliveryDaysMoscow || 2)),
        ),
        guid: itemKey,
        stockId: itemKey,
        vendorCode: sku,
        updatedAt: now,
        source: "api" as const,
      };
    })
    .filter(Boolean) as Offer[];
}

export async function abcpProbe(supplier: Supplier) {
  const host = normalizeAbcpBaseUrl(supplier.apiUrl);
  if (!host) throw new Error("Укажите host ABCP Public API из настроек сайта");
  // search/articles with empty-ish number still validates auth (error vs HTTP)
  const json = await abcpGet(
    "/search/articles",
    supplier.apiKey,
    supplier.apiKey2,
    { number: "OC47", useOnlineStocks: "0", withOutAnalogs: "1" },
    host,
    supplier.id,
  );
  return {
    ok: true,
    message: "Live OK: ABCP search/articles",
    items: asArray(json).length,
    supplier: {
      ...supplier,
      apiUrl: host,
      adapter: "abcp" as const,
      apiKind: "abcp-json" as const,
      authMode: "query" as const,
      authQueryParam: "userpsw",
    },
  };
}

export async function abcpSearch(
  supplier: Supplier,
  query: string,
): Promise<{ offers: Offer[]; message?: string; live: boolean }> {
  const fileHits = await searchCatalog(supplier, query, 80);
  const trimmed = query.trim();
  if (!trimmed) return { offers: fileHits, live: false, message: "Пустой запрос" };
  if (!supplier.apiUrl.trim() || !supplier.apiKey.trim() || !supplier.apiKey2.trim()) {
    return {
      offers: fileHits,
      live: false,
      message: fileHits.length ? undefined : "Нет host/login/пароля ABCP",
    };
  }
  const parts = trimmed.split(/\s+/);
  const brand = parts.length >= 2 ? parts[0] : "";
  const number = parts.length >= 2 ? parts.slice(1).join("") : trimmed.replace(/\s+/g, "");
  try {
    const params: Record<string, string> = {
      number,
      useOnlineStocks: "1",
    };
    if (brand) params.brand = brand;
    const json = await abcpGet(
      "/search/articles",
      supplier.apiKey,
      supplier.apiKey2,
      params,
      supplier.apiUrl,
      supplier.id,
    );
    const live = abcpRowsToOffers(supplier, asArray<Record<string, unknown>>(json));
    const map = new Map<string, Offer>();
    for (const offer of [...live, ...fileHits]) {
      if (!map.has(offer.id)) map.set(offer.id, offer);
    }
    return {
      offers: Array.from(map.values()).sort((a, b) => a.price - b.price || a.deliveryDays - b.deliveryDays),
      live: true,
      message: live.length ? undefined : "search/articles: пусто",
    };
  } catch (error) {
    return {
      offers: fileHits,
      live: false,
      message: error instanceof Error ? error.message : "ABCP недоступен",
    };
  }
}
