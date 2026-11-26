import { createHash } from "node:crypto";
import { offerKey, normalizeSku } from "@/lib/format";
import { searchCatalog } from "@/lib/file-catalog";
import { resolveSafeUrl } from "@/lib/safe-fetch";
import { captureSupplierResponse, classifyFetchError } from "@/lib/supplier-debug-log";
import type { Offer, Supplier } from "@/lib/types";

const TIMEOUT_MS = 25_000;

export type AbcpBrandHit = { brand: string; code: string; name?: string };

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
  // docs: site.public.api.abcp.ru — hostname обычно в нижнем регистре
  try {
    const u = new URL(root);
    u.hostname = u.hostname.toLowerCase();
    root = u.toString().replace(/\/+$/, "");
  } catch {
    // keep as-is
  }
  root = root.replace(/\/search\/(articles|brands)\/?$/i, "");
  return root.replace(/\/+$/, "");
}

function explainAbcpHttp(status: number, body: string): string {
  let apiMsg = "";
  let errorCode = "";
  try {
    const json = JSON.parse(body) as { errorCode?: number | string; errorMessage?: string; message?: string };
    if (json && typeof json === "object") {
      errorCode = json.errorCode != null ? String(json.errorCode) : "";
      apiMsg = str(json.errorMessage || json.message);
    }
  } catch {
    // empty / non-json
  }
  const codeBit = errorCode ? ` errorCode ${errorCode}` : "";
  const ipDenied =
    /IP address requires permission|whitelist|бел(ый|ом) спис|разреш/i.test(apiMsg) ||
    errorCode === "103" ||
    errorCode === "104";
  if (ipDenied) {
    return (
      `ABCP HTTP ${status}${codeBit}: IP не в белом списке API. ` +
      `Исходящий IP этого ПК нужно добавить у менеджера сайта (Авторусь/STparts/ABCP). ` +
      (apiMsg ? `Ответ: ${apiMsg}` : "")
    ).trim();
  }
  if (apiMsg) return `ABCP HTTP ${status}${codeBit}: ${apiMsg}`;

  if (status === 418 || (status === 403 && !body.trim())) {
    return (
      `ABCP HTTP ${status}: пустой ответ nginx (до API). ` +
      `Чаще всего IP этого ПК не в белом списке сайта или Public API не включён. ` +
      `Попросите менеджера добавить исходящий IP и проверить host *.public.api.abcp.ru.`
    );
  }
  if (status === 403) {
    return `ABCP HTTP 403${codeBit}: доступ запрещён (логин/права/IP). Проверьте userlogin, MD5-пароль и белый список IP.`;
  }
  if (status === 401) {
    return `ABCP HTTP 401${codeBit}: ошибка аутентификации. Проверьте KEY1 (userlogin) и KEY2 (пароль или уже MD5).`;
  }
  return `ABCP HTTP ${status}${codeBit}${body.trim() ? `: ${body.trim().slice(0, 160)}` : ""}`;
}

/** Docs paths end with trailing slash: /search/articles/ */
function abcpPath(path: string) {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return clean.endsWith("/") ? clean : `${clean}/`;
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
  const target = await resolveSafeUrl(`${host}${abcpPath(path)}`, origin);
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
      headers: {
        Accept: "application/json",
        "User-Agent": "SadParts/abcp",
      },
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
      throw new Error(explainAbcpHttp(response.status, text));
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
      const sku = str(row.articleCodeFix || row.articleCode || row.numberFix || row.number).replace(/[\s,]+/g, "");
      if (!sku) return null;
      const brand = str(row.brand) || "—";
      const itemKey = str(row.itemKey || row.supplierCode || row.distributorId);
      return {
        id: offerKey(supplier.id, sku, itemKey || str(row.distributorId ?? row.supplierCode) || "abcp"),
        supplierId: supplier.id,
        sku,
        brand,
        name: str(row.description || row.descriptionRu || sku),
        displayName: "",
        oem: normalizeSku(sku),
        crossOems: [] as string[],
        category: "Расходники",
        price: num(row.price),
        currency: str(row.currency || "RUB") || "RUB",
        stock: Math.max(0, num(row.availability ?? row.avail ?? row.quantity ?? row.stock)),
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

function parseAbcpBrandRows(json: unknown, code: string): AbcpBrandHit[] {
  const rows = asArray<Record<string, unknown>>(json);
  const out: AbcpBrandHit[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const brand = str(row.brand || row.brandName || row.name);
    if (!brand) continue;
    const key = brand.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      brand,
      code: str(row.numberFix || row.number || row.articleCodeFix || row.articleCode) || code,
      name: str(row.description || row.descriptionRu) || undefined,
    });
  }
  return out;
}

/** Probe: /search/brands/ — только number, без brand (как в доке). */
export async function abcpProbe(supplier: Supplier) {
  const host = normalizeAbcpBaseUrl(supplier.apiUrl);
  if (!host) throw new Error("Укажите host ABCP Public API из настроек сайта");
  const json = await abcpGet(
    "/search/brands/",
    supplier.apiKey,
    supplier.apiKey2,
    { number: "OC47" },
    host,
    supplier.id,
  );
  const brands = parseAbcpBrandRows(json, "OC47");
  return {
    ok: true,
    message: `Live OK: ABCP search/brands (${brands.length} бренд.)`,
    items: brands.length,
    method: "search/brands",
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

function parseAbcpQuery(query: string): { brand?: string; code: string } {
  const trimmed = query.trim();
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return { code: trimmed.replace(/\s+/g, "") };
  const a = parts[0];
  const b = parts.slice(1).join("");
  const aHasDigit = /\d/.test(a);
  const bHasDigit = /\d/.test(b);
  const aLooksBrand = /^[A-Za-zА-Яа-яЁё]/.test(a) && !/^\d/.test(a);
  const bLooksBrand = /^[A-Za-zА-Яа-яЁё]/.test(b) && !/^\d/.test(b);
  if (aLooksBrand && bHasDigit) return { brand: a, code: b };
  if (aHasDigit && bLooksBrand) return { brand: b, code: a.replace(/\s+/g, "") };
  if (aLooksBrand) return { brand: a, code: b };
  return { code: trimmed.replace(/\s+/g, "") };
}

export async function abcpSearch(
  supplier: Supplier,
  query: string,
  opts?: { brand?: string },
): Promise<{
  offers: Offer[];
  message?: string;
  live: boolean;
  brandOptions?: AbcpBrandHit[];
  needsBrand?: boolean;
}> {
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
  const parsed = parseAbcpQuery(trimmed);
  const preferred = (opts?.brand || parsed.brand || "").trim();
  try {
    if (!preferred) {
      const brandsJson = await abcpGet(
        "/search/brands/",
        supplier.apiKey,
        supplier.apiKey2,
        { number: parsed.code },
        supplier.apiUrl,
        supplier.id,
      );
      const pairs = parseAbcpBrandRows(brandsJson, parsed.code);
      if (!pairs.length) {
        return { offers: fileHits, live: true, message: "search/brands: бренд не найден" };
      }
      if (pairs.length > 1) {
        return {
          offers: fileHits,
          live: true,
          needsBrand: true,
          brandOptions: pairs.slice(0, 40),
          message: `Найдено брендов: ${pairs.length}. Выберите бренд для точной проценки.`,
        };
      }
      // one brand — continue
      const only = pairs[0]!;
      const json = await abcpGet(
        "/search/articles/",
        supplier.apiKey,
        supplier.apiKey2,
        {
          number: only.code || parsed.code,
          brand: only.brand,
          useOnlineStocks: "1",
        },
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
    }

    const json = await abcpGet(
      "/search/articles/",
      supplier.apiKey,
      supplier.apiKey2,
      {
        number: parsed.code,
        brand: preferred,
        useOnlineStocks: "1",
      },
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

/**
 * ABCP Orders V2 (класс PS `AbcpTheSklad`) — отдельный host/контур от Public Search.
 * Без конкретного orders-host и контракта V2 в карточке поставщика заказ не шлём.
 */
export async function abcpCreateOrderUnsupported(_supplier: unknown): Promise<never> {
  throw new Error(
    "ABCP Orders V2: нужен отдельный host заказов (как AbcpTheSklad в Parts Soft), не *.public.api.abcp.ru search. Укажите statusMap вручную; create_order — после появления orders-host в карточке.",
  );
}
