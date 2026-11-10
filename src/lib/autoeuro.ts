import { AUTOEURO_API_BASE } from "@/lib/constants";
import { offerKey, normalizeSku } from "@/lib/format";
import { searchCatalog } from "@/lib/file-catalog";
import { resolveSafeUrl } from "@/lib/safe-fetch";
import { captureSupplierResponse, classifyFetchError } from "@/lib/supplier-debug-log";
import type { Offer, Supplier } from "@/lib/types";

const TIMEOUT_MS = 25_000;

export type AutoeuroDelivery = { delivery_key: string; name: string; time_shift_msk?: number | string };
export type AutoeuroPayer = { payer_key: string; payer_name: string };
export type AutoeuroBrandHit = { brand: string; code: string; name?: string };
export type AutoeuroItem = {
  offer_key?: string;
  brand?: string;
  code?: string;
  name?: string;
  price?: number | string;
  currency?: string;
  amount?: number | string;
  packing?: number | string;
  warehouse_name?: string | null;
  warehouse_key?: string | null;
  delivery_time?: string | null;
  /** v2.0.4+ */
  delivery_time_max?: string | null;
  /** v2.0.9+ */
  product_id?: number | string;
  stock?: number | string;
  cross?: number | string | null;
};

function asArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === "object") return [value as T];
  return [];
}

function num(value: unknown, fallback = 0) {
  const n = typeof value === "number" ? value : Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
}

export function isAutoeuroSupplier(supplier: Supplier) {
  if (
    supplier.adapter === "autoeuro" ||
    supplier.apiKind === "autoeuro-json" ||
    supplier.presetId === "avto-evro"
  ) {
    return true;
  }
  // Detect by name/code, or by API host (not ЛК shop.autoeuro.ru alone).
  if (/авто-?евро|автоевро|autoeuro/i.test(`${supplier.name} ${supplier.code}`)) return true;
  return /https?:\/\/api\d*\.autoeuro\.ru\b/i.test(supplier.apiUrl || "");
}

export function normalizeAutoeuroBaseUrl(base?: string) {
  let root = (base || AUTOEURO_API_BASE).trim().replace(/\/+$/, "");
  if (!root) root = AUTOEURO_API_BASE;
  root = root.replace(/^http:\/\//i, "https://");
  // ЛК / Postman mistakes → canonical JSON v2 base
  if (/shop\.autoeuro\.ru|client\.autoeuro\.ru/i.test(root)) {
    root = AUTOEURO_API_BASE;
  }
  // Accept bare host → /api/v2/json
  if (/^https:\/\/api\d*\.autoeuro\.ru\/?$/i.test(root)) {
    root = `${root.replace(/\/+$/, "")}/api/v2/json`;
  }
  root = root.replace(
    /\/(get_balance|get_deliveries|get_warehouses|get_payers|search_items|search_brands|create_order|get_orders|get_statuses)\/?$/i,
    "",
  );
  return root.replace(/\/+$/, "");
}

async function autoeuroPost(
  action: string,
  apiKey: string,
  body: Record<string, unknown> | undefined,
  baseUrl: string,
  supplierId?: string,
) {
  const key = apiKey.trim();
  if (!key) throw new Error("Для АвтоЕвро нужен API-ключ из ЛК shop.autoeuro.ru");
  if (/[^\x00-\xFF]/.test(key)) {
    throw new Error(
      "API-ключ содержит недопустимые символы (например •). Вставьте ключ из ЛК заново, не маску из интерфейса.",
    );
  }
  const origin = new URL("https://api.autoeuro.ru");
  const target = await resolveSafeUrl(`${normalizeAutoeuroBaseUrl(baseUrl)}/${action}`, origin);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const payload = body ? JSON.stringify(body) : undefined;
  try {
    if (payload && body) {
      await captureSupplierResponse({
        supplierId,
        label: `autoeuro ${action} request`,
        kind: "json",
        body: payload,
        secrets: [
          key,
          typeof body.delivery_key === "string" ? body.delivery_key : "",
          typeof body.payer_key === "string" ? body.payer_key : "",
        ],
        meta: { url: target.toString() },
      });
    }
    const response = await fetch(target, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        key,
      },
      body: payload,
      cache: "no-store",
      signal: controller.signal,
    });
    const text = await response.text();
    await captureSupplierResponse({
      supplierId,
      label: `autoeuro ${action} response`,
      kind: "json",
      body: text,
      secrets: [key],
      meta: { url: target.toString(), status: response.status, ok: response.ok },
    });
    if (!response.ok) {
      throw new Error(`АвтоЕвро ${action} ответил ${response.status}`);
    }
    let json: { DATA?: unknown; ERROR?: { code?: number; message?: string }; META?: unknown };
    try {
      json = JSON.parse(text) as typeof json;
    } catch {
      throw new Error(`АвтоЕвро ${action}: ответ не JSON`);
    }
    if (json.ERROR?.message) {
      const code = json.ERROR.code;
      if (code === 401 || code === 403) {
        throw new Error(`АвтоЕвро ${action} ответил ${code}: ${json.ERROR.message}`);
      }
      throw new Error(json.ERROR.message);
    }
    return json;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Timeout: АвтоЕвро не ответил вовремя");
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

export async function autoeuroGetBalance(supplier: Supplier) {
  const json = await autoeuroPost("get_balance", supplier.apiKey, undefined, supplier.apiUrl, supplier.id);
  const row = asArray<Record<string, unknown>>(json.DATA)[0] ?? (json.DATA as Record<string, unknown>) ?? {};
  return {
    balance: num(row.balance),
    credit: num(row.credit),
    limit: num(row.limit),
    active: num(row.active, 1) === 1,
    raw: row,
  };
}

export async function autoeuroGetDeliveries(supplier: Supplier): Promise<AutoeuroDelivery[]> {
  const json = await autoeuroPost("get_deliveries", supplier.apiKey, undefined, supplier.apiUrl, supplier.id);
  return asArray<AutoeuroDelivery>(json.DATA).filter((item) => item?.delivery_key);
}

export async function autoeuroGetPayers(supplier: Supplier): Promise<AutoeuroPayer[]> {
  const json = await autoeuroPost("get_payers", supplier.apiKey, undefined, supplier.apiUrl, supplier.id);
  return asArray<AutoeuroPayer>(json.DATA).filter((item) => item?.payer_key);
}

export async function ensureAutoeuroDelivery(supplier: Supplier): Promise<Supplier> {
  const httpsUrl = normalizeAutoeuroBaseUrl(supplier.apiUrl || AUTOEURO_API_BASE);
  let next: Supplier = {
    ...supplier,
    apiUrl: httpsUrl,
    adapter: "autoeuro",
    apiKind: "autoeuro-json",
    authMode: "header",
    authHeaderName: "key",
  };
  if (next.deliveryKey?.trim()) return next;
  const deliveries = await autoeuroGetDeliveries(next);
  if (!deliveries.length) {
    throw new Error("АвтоЕвро: get_deliveries пуст — нет delivery_key для поиска");
  }
  return { ...next, deliveryKey: deliveries[0].delivery_key };
}

export async function autoeuroSearchBrands(supplier: Supplier, code: string): Promise<AutoeuroBrandHit[]> {
  const json = await autoeuroPost(
    "search_brands",
    supplier.apiKey,
    { code: code.trim() },
    supplier.apiUrl,
    supplier.id,
  );
  return asArray<AutoeuroBrandHit>(json.DATA).filter((item) => item?.brand && item?.code);
}

export async function autoeuroSearchItems(
  supplier: Supplier,
  input: { brand: string; code: string; deliveryKey: string; withCrosses?: boolean; withOffers?: boolean },
): Promise<AutoeuroItem[]> {
  const json = await autoeuroPost(
    "search_items",
    supplier.apiKey,
    {
      brand: input.brand,
      code: input.code,
      delivery_key: input.deliveryKey,
      with_crosses: input.withCrosses === false ? 0 : 1,
      with_offers: input.withOffers ? 1 : 0,
    },
    supplier.apiUrl,
    supplier.id,
  );
  return asArray<AutoeuroItem>(json.DATA);
}

function daysFromDeliveryTime(value?: string | null, fallback = 2) {
  // Docs: NULL delivery_time = товар уже на выбранном ПВЗ/складе → 0 дней.
  if (value == null || String(value).trim() === "") return 0;
  const at = Date.parse(String(value).replace(" ", "T"));
  if (!Number.isFinite(at)) return fallback;
  const days = Math.ceil((at - Date.now()) / 86_400_000);
  return Math.max(0, days);
}

/** Docs: cross NULL = искомый; 0 кросс; 1 замена; 2 синоним бренда; 3 проверенный кросс; 10–12 комплект/часть/тюнинг. */
const AUTOEURO_CROSS_LABEL: Record<string, string> = {
  "0": "кросс",
  "1": "замена номера",
  "2": "синоним бренда",
  "3": "проверенный кросс",
  "10": "комплект",
  "11": "часть",
  "12": "тюнинг",
};

function autoeuroCrossLabel(cross: AutoeuroItem["cross"]) {
  if (cross == null || cross === "") return "";
  return AUTOEURO_CROSS_LABEL[String(cross)] || `кросс:${cross}`;
}

export function autoeuroItemsToOffers(supplier: Supplier, items: AutoeuroItem[]): Offer[] {
  const now = new Date().toISOString();
  const requested = new Set<string>();
  const analogs = new Set<string>();
  for (const item of items) {
    const code = normalizeSku(String(item.code || ""));
    if (!code) continue;
    if (item.cross == null || item.cross === "") requested.add(code);
    else analogs.add(code);
  }
  return items
    .map((item) => {
      const sku = String(item.code || "").replace(/[\s,]+/g, "");
      if (!sku) return null;
      const skuNorm = normalizeSku(sku);
      const label = autoeuroCrossLabel(item.cross);
      const isAnalog = Boolean(label);
      const crossOems = isAnalog
        ? Array.from(requested).filter((code) => code !== skuNorm).slice(0, 40)
        : Array.from(analogs).filter((code) => code !== skuNorm).slice(0, 40);
      const baseName = String(item.name || sku);
      const offerToken = item.offer_key || `${sku}:${item.warehouse_key || item.warehouse_name || "ae"}`;
      return {
        id: offerKey(supplier.id, sku, offerToken),
        supplierId: supplier.id,
        sku,
        brand: String(item.brand || "—"),
        name: label ? `${baseName} · ${label}` : baseName,
        displayName: "",
        oem: skuNorm,
        crossOems,
        category: "Расходники",
        price: num(item.price),
        currency: String(item.currency || "RUB"),
        stock: num(item.amount),
        warehouse: String(item.warehouse_name || item.warehouse_key || "АвтоЕвро"),
        multiplicity: Math.max(1, num(item.packing, 1) || 1),
        deliveryDays: daysFromDeliveryTime(
          item.delivery_time ?? item.delivery_time_max,
          supplier.deliveryDaysMoscow || 2,
        ),
        stockId: item.offer_key || "",
        vendorCode: sku,
        notes: label || undefined,
        updatedAt: now,
        source: "api" as const,
      };
    })
    .filter(Boolean) as Offer[];
}

function parseAutoeuroQuery(query: string): { brand?: string; code: string } {
  const trimmed = query.trim();
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return { code: trimmed.replace(/\s+/g, "") };
  const a = parts[0];
  const b = parts.slice(1).join(" ");
  const aHasDigit = /\d/.test(a);
  const bHasDigit = /\d/.test(b);
  const aLooksBrand = /^[A-Za-zА-Яа-яЁё]/.test(a) && !/^\d/.test(a);
  const bLooksBrand = /^[A-Za-zА-Яа-яЁё]/.test(b) && !/^\d/.test(b);
  // "ZIC 202615" or "202615 ZIC"
  if (aLooksBrand && bHasDigit) return { brand: a, code: b.replace(/\s+/g, "") };
  if (aHasDigit && bLooksBrand) return { brand: b, code: a.replace(/\s+/g, "") };
  if (aLooksBrand) return { brand: a, code: b.replace(/\s+/g, "") };
  return { code: trimmed.replace(/\s+/g, "") };
}

/** Сколько брендов с search_brands сразу гнать в search_items (как Росско: сразу офферы+кроссы). */
const AUTOEURO_BRAND_SEARCH_CAP = 8;

/**
 * Live search: артикул → search_brands → search_items с кроссами и партнёрскими офферами.
 * Без явного бренда не блокируем UI: тянем топ брендов и аналоги (как Росско).
 */
export async function autoeuroSearch(
  supplier: Supplier,
  query: string,
  opts?: { brand?: string },
): Promise<{
  offers: Offer[];
  message?: string;
  live: boolean;
  brandOptions?: AutoeuroBrandHit[];
  needsBrand?: boolean;
}> {
  const fileHits = await searchCatalog(supplier, query, 80);
  const trimmed = query.trim();
  if (!trimmed) {
    return { offers: fileHits, live: false, message: "Пустой запрос" };
  }
  if (!supplier.apiKey.trim()) {
    return {
      offers: fileHits,
      live: false,
      message: fileHits.length ? undefined : "Нет API-ключа АвтоЕвро",
    };
  }

  try {
    const ready = await ensureAutoeuroDelivery(supplier);
    const deliveryKey = ready.deliveryKey!.trim();
    const parsed = parseAutoeuroQuery(trimmed);
    const preferred = (opts?.brand || parsed.brand || "").trim();
    let pairs: AutoeuroBrandHit[] = [];
    let allBrandOptions: AutoeuroBrandHit[] | undefined;

    if (preferred) {
      pairs = [{ brand: preferred, code: parsed.code }];
    } else {
      const brands = await autoeuroSearchBrands(ready, parsed.code);
      if (!brands.length) {
        return {
          offers: fileHits,
          live: true,
          message: "search_brands: бренд не найден",
        };
      }
      allBrandOptions = brands.slice(0, 40);
      pairs = brands.slice(0, AUTOEURO_BRAND_SEARCH_CAP);
    }

    const batches = await Promise.all(
      pairs.map((pair) =>
        autoeuroSearchItems(ready, {
          brand: pair.brand,
          code: pair.code,
          deliveryKey,
          withCrosses: true,
          withOffers: true,
        }).catch(() => [] as AutoeuroItem[]),
      ),
    );
    const items = batches.flat();
    const live = autoeuroItemsToOffers(ready, items);
    const map = new Map<string, Offer>();
    for (const offer of [...live, ...fileHits]) {
      if (!map.has(offer.id)) map.set(offer.id, offer);
    }
    const manyBrands = Boolean(allBrandOptions && allBrandOptions.length > 1);
    return {
      offers: Array.from(map.values()).sort((a, b) => a.price - b.price || a.deliveryDays - b.deliveryDays),
      live: true,
      brandOptions: allBrandOptions,
      // Чипы бренда для уточнения, но таблица уже с офферами/кроссами — не пустой экран.
      needsBrand: manyBrands && live.length === 0,
      message: live.length
        ? undefined
        : manyBrands
          ? `Брендов: ${allBrandOptions!.length}. Выберите бренд или проверьте delivery_key.`
          : "search_items: пусто",
    };
  } catch (error) {
    return {
      offers: fileHits,
      live: false,
      message: error instanceof Error ? error.message : "АвтоЕвро недоступен",
    };
  }
}

export async function autoeuroGetWarehouses(supplier: Supplier, deliveryKey?: string) {
  const body = deliveryKey?.trim() ? { delivery_key: deliveryKey.trim() } : undefined;
  const json = await autoeuroPost("get_warehouses", supplier.apiKey, body, supplier.apiUrl, supplier.id);
  return asArray<Record<string, unknown>>(json.DATA);
}

export async function autoeuroGetStatuses(supplier: Supplier) {
  const json = await autoeuroPost("get_statuses", supplier.apiKey, undefined, supplier.apiUrl, supplier.id);
  return asArray<Record<string, unknown>>(json.DATA);
}

export type AutoeuroOrderItem = {
  offer_key: string;
  quantity: number;
  price?: number;
  comment?: string;
};

export async function autoeuroCreateOrder(
  supplier: Supplier,
  input: {
    deliveryKey: string;
    payerKey: string;
    items: AutoeuroOrderItem[];
    waitAllGoods?: boolean;
    comment?: string;
    deliveryDate?: string;
  },
) {
  const deliveryKey = input.deliveryKey.trim() || supplier.deliveryKey?.trim() || "";
  const payerKey = input.payerKey.trim() || supplier.payerKey?.trim() || "";
  if (!deliveryKey) throw new Error("create_order: нужен delivery_key");
  if (!payerKey) throw new Error("create_order: нужен payer_key из get_payers");
  if (!input.items.length) throw new Error("create_order: пустой stock_items");
  const json = await autoeuroPost(
    "create_order",
    supplier.apiKey,
    {
      delivery_key: deliveryKey,
      payer_key: payerKey,
      stock_items: input.items.map((item) => ({
        offer_key: item.offer_key,
        quantity: item.quantity,
        ...(item.price != null ? { price: item.price } : {}),
        ...(item.comment ? { comment: item.comment } : {}),
      })),
      wait_all_goods: input.waitAllGoods === false ? 0 : 1,
      ...(input.comment ? { comment: input.comment } : {}),
      ...(input.deliveryDate ? { delivery_date: input.deliveryDate } : {}),
    },
    supplier.apiUrl,
    supplier.id,
  );
  const row = asArray<Record<string, unknown>>(json.DATA)[0] ?? (json.DATA as Record<string, unknown>) ?? {};
  return {
    orderId: row.order_id == null ? null : num(row.order_id),
    result: Boolean(row.result),
    description: String(row.result_description ?? ""),
    raw: row,
  };
}

export async function autoeuroGetOrders(
  supplier: Supplier,
  input?: {
    orders?: Array<string | number>;
    from?: string;
    to?: string;
    deliveryKey?: string;
    payerKey?: string;
  },
) {
  const body: Record<string, unknown> = {};
  if (input?.orders?.length) {
    body.orders = input.orders;
  } else if (input?.from && input?.to) {
    body.filters = {
      dates: { from: input.from, to: input.to },
      ...(input.deliveryKey ? { delivery_key: input.deliveryKey } : {}),
      ...(input.payerKey ? { payer_key: input.payerKey } : {}),
    };
  }
  const json = await autoeuroPost(
    "get_orders",
    supplier.apiKey,
    Object.keys(body).length ? body : undefined,
    supplier.apiUrl,
    supplier.id,
  );
  return asArray<Record<string, unknown>>(json.DATA);
}

export async function ensureAutoeuroPayer(supplier: Supplier): Promise<Supplier> {
  const ready = await ensureAutoeuroDelivery(supplier);
  if (ready.payerKey?.trim()) return ready;
  const payers = await autoeuroGetPayers(ready);
  if (!payers.length) {
    throw new Error("АвтоЕвро: get_payers пуст — нет payer_key для create_order");
  }
  return { ...ready, payerKey: payers[0].payer_key };
}

export async function autoeuroProbe(supplier: Supplier) {
  if (!supplier.apiKey.trim()) {
    throw new Error("Укажите API-ключ АвтоЕвро из ЛК shop.autoeuro.ru");
  }
  const balance = await autoeuroGetBalance(supplier);
  let ready = await ensureAutoeuroDelivery(supplier);
  try {
    ready = await ensureAutoeuroPayer(ready);
  } catch {
    // payer optional for probe/search; required only for create_order
  }
  const deliveries = await autoeuroGetDeliveries(ready);
  return {
    ok: true,
    balance,
    deliveries,
    supplier: ready,
    message: `Live OK: get_balance + get_deliveries (${deliveries.length})${
      ready.payerKey ? ` · payer_key` : ""
    }`,
  };
}
