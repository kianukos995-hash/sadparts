import { offerKey, normalizeSku } from "@/lib/format";
import { searchCatalog } from "@/lib/file-catalog";
import { resolveSafeUrl } from "@/lib/safe-fetch";
import { captureSupplierResponse, classifyFetchError } from "@/lib/supplier-debug-log";
import type { Offer, Supplier } from "@/lib/types";

const TIMEOUT_MS = 25_000;

type TokenCache = { token: string; expiresAt: number };
const tokenBySupplier = new Map<string, TokenCache>();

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

export function isShateSupplier(supplier: Supplier) {
  return (
    supplier.adapter === "shate" ||
    supplier.apiKind === "shate-json" ||
    supplier.presetId === "shate-m" ||
    /шате|shate/i.test(`${supplier.name} ${supplier.code}`)
  );
}

export function normalizeShateBaseUrl(base?: string) {
  let root = (base || "").trim().replace(/\/+$/, "");
  if (!root) return "";
  root = root.replace(/^http:\/\//i, "https://");
  root = root.replace(/\/api\/v1(?:\/.*)?$/i, "");
  return root.replace(/\/+$/, "");
}

async function shateRequest(
  method: "GET" | "POST",
  path: string,
  baseUrl: string,
  opts: {
    token?: string;
    form?: Record<string, string>;
    json?: unknown;
    supplierId?: string;
    secrets?: string[];
  },
) {
  const host = normalizeShateBaseUrl(baseUrl);
  if (!host) {
    throw new Error("Для ШАТЕ-М укажите API-host от менеджера (дока без абсолютного хоста)");
  }
  const origin = new URL(host);
  const target = await resolveSafeUrl(`${host}${path.startsWith("/") ? path : `/${path}`}`, origin);
  const headers = new Headers({ Accept: "application/json" });
  if (opts.token) headers.set("Authorization", `Bearer ${opts.token}`);
  let body: string | undefined;
  if (opts.form) {
    headers.set("Content-Type", "application/x-www-form-urlencoded");
    body = new URLSearchParams(opts.form).toString();
  } else if (opts.json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(opts.json);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    if (body) {
      await captureSupplierResponse({
        supplierId: opts.supplierId,
        label: `shate ${path} request`,
        kind: "json",
        body,
        secrets: opts.secrets,
        meta: { url: target.toString(), method },
      });
    }
    const response = await fetch(target, {
      method,
      headers,
      body,
      cache: "no-store",
      signal: controller.signal,
    });
    const text = await response.text();
    await captureSupplierResponse({
      supplierId: opts.supplierId,
      label: `shate ${path} response`,
      kind: "json",
      body: text,
      secrets: [...(opts.secrets ?? []), opts.token ?? ""],
      meta: { url: target.toString(), status: response.status, ok: response.ok },
    });
    if (!response.ok) {
      throw new Error(`ШАТЕ-М ${path} ответил ${response.status}`);
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new Error(`ШАТЕ-М ${path}: ответ не JSON`);
    }
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Timeout: ШАТЕ-М не ответил вовремя");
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

export async function shateLogin(supplier: Supplier): Promise<string> {
  const cached = tokenBySupplier.get(supplier.id);
  if (cached && cached.expiresAt > Date.now() + 30_000) return cached.token;

  const login = supplier.apiKey.trim();
  const password = supplier.apiKey2.trim();
  const apiKeyOnly = login && !password ? login : "";
  let json: unknown;
  if (apiKeyOnly || (/^[0-9a-f-]{20,}$/i.test(login) && !password)) {
    json = await shateRequest("POST", "/api/v1/auth/loginByapiKey", supplier.apiUrl, {
      form: { apikey: apiKeyOnly || login },
      supplierId: supplier.id,
      secrets: [apiKeyOnly || login],
    });
  } else {
    if (!login || !password) throw new Error("Для ШАТЕ-М нужны Login+Password или ApiKey");
    json = await shateRequest("POST", "/api/v1/auth/login", supplier.apiUrl, {
      form: { Login: login, Password: password },
      supplierId: supplier.id,
      secrets: [login, password],
    });
  }
  const row = (json && typeof json === "object" ? json : {}) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!row.access_token) throw new Error("ШАТЕ-М: нет access_token в ответе login");
  const expiresIn = Math.max(60, Number(row.expires_in) || 3600);
  tokenBySupplier.set(supplier.id, {
    token: row.access_token,
    expiresAt: Date.now() + expiresIn * 1000,
  });
  return row.access_token;
}

export function shateRowsToOffers(supplier: Supplier, rows: Record<string, unknown>[]): Offer[] {
  const now = new Date().toISOString();
  return rows
    .map((row) => {
      const article = (row.article && typeof row.article === "object"
        ? (row.article as Record<string, unknown>)
        : row) as Record<string, unknown>;
      const sku = str(
        article.code ?? article.articleCode ?? article.number ?? row.code ?? row.articleCode,
      ).replace(/\s+/g, "");
      if (!sku) return null;
      const location = str(
        row.locationName ?? row.locationCode ?? row.warehouse ?? article.locationName,
      );
      const priceId = str(row.priceId ?? row.id ?? row.offerId ?? location);
      return {
        id: offerKey(supplier.id, sku, priceId || "shate"),
        supplierId: supplier.id,
        sku,
        brand: str(article.tradeMarkName ?? article.brand ?? row.brand ?? row.tradeMarkName) || "—",
        name: str(article.name ?? article.description ?? row.name) || sku,
        displayName: "",
        oem: normalizeSku(sku),
        crossOems: [],
        category: "Расходники",
        price: num(row.price ?? row.priceValue ?? article.price),
        currency: str(row.currency) || "RUB",
        stock: num(row.quantity ?? row.qty ?? row.available ?? article.quantity),
        warehouse: location || "ШАТЕ-М",
        multiplicity: Math.max(1, num(row.multiplicity ?? row.packing, 1) || 1),
        deliveryDays: Math.max(
          0,
          Math.round(num(row.deliveryDays ?? row.deliveryPeriod ?? row.days, supplier.deliveryDaysMoscow || 2)),
        ),
        guid: str(article.articleId ?? article.id ?? row.articleId),
        stockId: priceId,
        vendorCode: sku,
        updatedAt: now,
        source: "api" as const,
      };
    })
    .filter(Boolean) as Offer[];
}

export async function shateProbe(supplier: Supplier) {
  if (!normalizeShateBaseUrl(supplier.apiUrl)) {
    throw new Error("Укажите API-host ШАТЕ-М от менеджера (например https://… из договора)");
  }
  const token = await shateLogin(supplier);
  // locations is a light authenticated call
  try {
    await shateRequest("GET", "/api/v1/locations", supplier.apiUrl, {
      token,
      supplierId: supplier.id,
      secrets: [token, supplier.apiKey, supplier.apiKey2],
    });
  } catch {
    await shateRequest("GET", "/api/v1/customer/agreements", supplier.apiUrl, {
      token,
      supplierId: supplier.id,
      secrets: [token, supplier.apiKey, supplier.apiKey2],
    });
  }
  return {
    ok: true,
    message: "Live OK: ШАТЕ-М auth + locations/agreements",
    supplier: {
      ...supplier,
      apiUrl: normalizeShateBaseUrl(supplier.apiUrl),
      adapter: "shate" as const,
      apiKind: "shate-json" as const,
      authMode: "bearer" as const,
    },
  };
}

export async function shateSearch(
  supplier: Supplier,
  query: string,
): Promise<{ offers: Offer[]; message?: string; live: boolean }> {
  const fileHits = await searchCatalog(supplier, query, 80);
  const art = query.trim().replace(/\s+/g, "");
  if (!art) return { offers: fileHits, live: false, message: "Пустой запрос" };
  if (!normalizeShateBaseUrl(supplier.apiUrl) || !supplier.apiKey.trim()) {
    return {
      offers: fileHits,
      live: false,
      message: fileHits.length ? undefined : "Нет host/ключей ШАТЕ-М",
    };
  }
  try {
    const token = await shateLogin(supplier);
    const found = await shateRequest(
      "GET",
      `/api/v1/articles/search/${encodeURIComponent(art)}`,
      supplier.apiUrl,
      { token, supplierId: supplier.id, secrets: [token, supplier.apiKey, supplier.apiKey2] },
    );
    const articles = asArray<Record<string, unknown>>(
      (found as { items?: unknown })?.items ?? found,
    );
    const articleId = str(articles[0]?.articleId ?? articles[0]?.id ?? articles[0]?.ArticleId);
    if (!articleId) {
      return { offers: fileHits, live: true, message: "articles/search: артикул не найден" };
    }
    const prices = await shateRequest("POST", "/api/v1/prices/search", supplier.apiUrl, {
      token,
      json: { ArticleId: articleId, IncludeAnalogs: true },
      supplierId: supplier.id,
      secrets: [token, supplier.apiKey, supplier.apiKey2],
    });
    const rows = asArray<Record<string, unknown>>(
      (prices as { items?: unknown; prices?: unknown })?.items ??
        (prices as { prices?: unknown })?.prices ??
        prices,
    );
    const live = shateRowsToOffers(supplier, rows);
    const map = new Map<string, Offer>();
    for (const offer of [...live, ...fileHits]) {
      if (!map.has(offer.id)) map.set(offer.id, offer);
    }
    return {
      offers: Array.from(map.values()).sort((a, b) => a.price - b.price || a.deliveryDays - b.deliveryDays),
      live: true,
      message: live.length ? undefined : "prices/search: пусто",
    };
  } catch (error) {
    return {
      offers: fileHits,
      live: false,
      message: error instanceof Error ? error.message : "ШАТЕ-М недоступен",
    };
  }
}
