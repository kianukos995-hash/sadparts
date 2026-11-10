import { BERG_API_BASE } from "@/lib/constants";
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

export function isBergSupplier(supplier: Supplier) {
  return (
    supplier.adapter === "berg" ||
    supplier.apiKind === "berg-json" ||
    supplier.presetId === "berg" ||
    /^berg$|берг/i.test(`${supplier.name} ${supplier.code}`.trim())
  );
}

export function normalizeBergBaseUrl(base?: string) {
  let root = (base || BERG_API_BASE).trim().replace(/\/+$/, "");
  if (!root) root = BERG_API_BASE;
  root = root.replace(/^http:\/\//i, "https://");
  if (/^https:\/\/api\.berg\.ru\/?$/i.test(root)) root = BERG_API_BASE;
  root = root.replace(/\/ordering\/get_stock(?:\.json)?\/?$/i, "");
  return root.replace(/\/+$/, "");
}

async function bergPost(
  path: string,
  apiKey: string,
  body: Record<string, unknown>,
  baseUrl: string,
  supplierId?: string,
) {
  const key = apiKey.trim();
  if (!key) throw new Error("Для BERG нужен API-ключ (X-Berg-API-Key) из ЛК");
  const origin = new URL("https://api.berg.ru");
  const target = await resolveSafeUrl(`${normalizeBergBaseUrl(baseUrl)}${path}`, origin);
  const payload = JSON.stringify(body);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    await captureSupplierResponse({
      supplierId,
      label: `berg ${path} request`,
      kind: "json",
      body: payload,
      secrets: [key],
      meta: { url: target.toString() },
    });
    const response = await fetch(target, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Berg-API-Key": key,
      },
      body: payload,
      cache: "no-store",
      signal: controller.signal,
    });
    const text = await response.text();
    await captureSupplierResponse({
      supplierId,
      label: `berg ${path} response`,
      kind: "json",
      body: text,
      secrets: [key],
      meta: { url: target.toString(), status: response.status, ok: response.ok },
    });
    if (!response.ok) {
      throw new Error(`BERG ${path} ответил ${response.status}`);
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new Error(`BERG ${path}: ответ не JSON`);
    }
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Timeout: BERG не ответил вовремя");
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

function extractOffers(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) return raw as Record<string, unknown>[];
  const root = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  for (const key of ["resources", "items", "offers", "data", "result"]) {
    const node = root[key];
    if (Array.isArray(node)) return node as Record<string, unknown>[];
  }
  // Nested: resources[].offers[]
  const resources = asArray<Record<string, unknown>>(root.resources ?? root.items);
  const flat: Record<string, unknown>[] = [];
  for (const resource of resources) {
    const offers = asArray<Record<string, unknown>>(resource.offers ?? resource.stock ?? resource);
    if (offers.length && offers[0] !== resource) {
      for (const offer of offers) {
        flat.push({
          ...offer,
          resource_article: offer.resource_article ?? resource.resource_article ?? resource.article,
          brand_name: offer.brand_name ?? resource.brand_name ?? resource.brand,
          name: offer.name ?? resource.name,
          resource_id: offer.resource_id ?? resource.resource_id ?? resource.id,
        });
      }
    } else {
      flat.push(resource);
    }
  }
  return flat;
}

export function bergRowsToOffers(supplier: Supplier, rows: Record<string, unknown>[]): Offer[] {
  const now = new Date().toISOString();
  return rows
    .map((row) => {
      const sku = str(row.resource_article ?? row.article ?? row.art ?? row.code).replace(/\s+/g, "");
      if (!sku) return null;
      const warehouse = str(row.warehouse_name ?? row.warehouse ?? row.whse) || "BERG";
      const idHint = str(row.id ?? row.resource_id ?? row.offer_id ?? warehouse);
      return {
        id: offerKey(supplier.id, sku, idHint),
        supplierId: supplier.id,
        sku,
        brand: str(row.brand_name ?? row.brand) || "—",
        name: str(row.name ?? row.nomenclature) || sku,
        displayName: "",
        oem: normalizeSku(sku),
        crossOems: [],
        category: "Расходники",
        price: num(row.price ?? row.cost),
        currency: "RUB",
        stock: num(row.quantity ?? row.qty ?? row.stock ?? row.available),
        warehouse,
        multiplicity: Math.max(1, num(row.multiplicity ?? row.packing, 1) || 1),
        deliveryDays: Math.max(0, Math.round(num(row.delivery ?? row.days, supplier.deliveryDaysMoscow || 2))),
        guid: str(row.resource_id ?? row.id),
        stockId: idHint,
        vendorCode: sku,
        updatedAt: now,
        source: "api" as const,
      };
    })
    .filter(Boolean) as Offer[];
}

export async function bergProbe(supplier: Supplier) {
  const key = supplier.apiKey.trim();
  if (!key) throw new Error("Укажите API-ключ BERG (X-Berg-API-Key)");
  // Lightweight stock probe with a known common article — auth/IP check.
  const json = await bergPost(
    "/ordering/get_stock.json",
    key,
    {
      analogs: 0,
      warehouse_types: [1, 2],
      items: [{ resource_article: "OC47", brand_name: "KNECHT" }],
    },
    supplier.apiUrl,
    supplier.id,
  );
  return {
    ok: true,
    message: "Live OK: BERG get_stock",
    raw: json,
    supplier: {
      ...supplier,
      apiUrl: normalizeBergBaseUrl(supplier.apiUrl),
      adapter: "berg" as const,
      apiKind: "berg-json" as const,
      authMode: "header" as const,
      authHeaderName: "X-Berg-API-Key",
    },
  };
}

export async function bergSearch(
  supplier: Supplier,
  query: string,
): Promise<{ offers: Offer[]; message?: string; live: boolean }> {
  const fileHits = await searchCatalog(supplier, query, 80);
  const trimmed = query.trim();
  if (!trimmed) return { offers: fileHits, live: false, message: "Пустой запрос" };
  if (!supplier.apiKey.trim()) {
    return { offers: fileHits, live: false, message: fileHits.length ? undefined : "Нет ключа BERG" };
  }
  const parts = trimmed.split(/\s+/);
  const brand = parts.length >= 2 ? parts[0] : "";
  const article = parts.length >= 2 ? parts.slice(1).join("") : trimmed.replace(/\s+/g, "");
  try {
    const body: Record<string, unknown> = {
      analogs: 1,
      warehouse_types: [1, 2, 3],
      items: brand
        ? [{ resource_article: article, brand_name: brand }]
        : [{ resource_article: article }],
    };
    const json = await bergPost(
      "/ordering/get_stock.json",
      supplier.apiKey,
      body,
      supplier.apiUrl,
      supplier.id,
    );
    const live = bergRowsToOffers(supplier, extractOffers(json));
    const map = new Map<string, Offer>();
    for (const offer of [...live, ...fileHits]) {
      if (!map.has(offer.id)) map.set(offer.id, offer);
    }
    return {
      offers: Array.from(map.values()).sort((a, b) => a.price - b.price || a.deliveryDays - b.deliveryDays),
      live: true,
      message: live.length ? undefined : "get_stock: пусто",
    };
  } catch (error) {
    return {
      offers: fileHits,
      live: false,
      message: error instanceof Error ? error.message : "BERG недоступен",
    };
  }
}
