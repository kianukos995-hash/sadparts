import { FORUM_AUTO_API_BASE } from "@/lib/constants";
import { offerKey, normalizeSku } from "@/lib/format";
import { searchCatalog } from "@/lib/file-catalog";
import { resolveSafeUrl } from "@/lib/safe-fetch";
import { captureSupplierResponse, classifyFetchError } from "@/lib/supplier-debug-log";
import type { Offer, Supplier } from "@/lib/types";

const TIMEOUT_MS = 25_000;

export type ForumGoodsRow = {
  gid?: string | number;
  brand?: string;
  art?: string;
  name?: string;
  d_deliv?: string | number;
  h_deliv?: string | number;
  kr?: string | number;
  num?: string | number;
  price?: string | number;
  whse?: string;
  is_returnable?: string | number | boolean;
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

function str(value: unknown) {
  if (value == null) return "";
  return String(value).trim();
}

export function isForumAutoSupplier(supplier: Supplier) {
  return (
    supplier.adapter === "forum" ||
    supplier.apiKind === "forum-json" ||
    supplier.presetId === "forum-auto" ||
    /forum-?auto|форум[- ]?авто/i.test(`${supplier.name} ${supplier.code}`)
  );
}

export function normalizeForumBaseUrl(base?: string) {
  let root = (base || FORUM_AUTO_API_BASE).trim().replace(/\/+$/, "");
  if (!root) root = FORUM_AUTO_API_BASE;
  root = root.replace(/^http:\/\//i, "https://");
  if (/^https:\/\/api\.forum-auto\.ru\/?$/i.test(root)) {
    root = FORUM_AUTO_API_BASE;
  }
  root = root.replace(/\/(clientinfo|listgoods)\/?$/i, "");
  return root.replace(/\/+$/, "");
}

async function forumGet(
  action: "clientinfo" | "listgoods",
  login: string,
  pass: string,
  params: Record<string, string>,
  baseUrl: string,
  supplierId?: string,
) {
  if (!login.trim() || !pass.trim()) {
    throw new Error("Для Forum-Auto нужны login и pass из кабинета");
  }
  const origin = new URL("https://api.forum-auto.ru");
  const target = await resolveSafeUrl(`${normalizeForumBaseUrl(baseUrl)}/${action}`, origin);
  target.searchParams.set("login", login.trim());
  target.searchParams.set("pass", pass.trim());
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
      label: `forum ${action} response`,
      kind: "json",
      body: text,
      secrets: [login, pass],
      meta: {
        url: target.toString().replace(pass, "***").replace(login, "***"),
        status: response.status,
        ok: response.ok,
      },
    });
    if (!response.ok) {
      throw new Error(`Forum-Auto ${action} ответил ${response.status}`);
    }
    let json: unknown;
    try {
      json = JSON.parse(text) as unknown;
    } catch {
      throw new Error(`Forum-Auto ${action}: ответ не JSON`);
    }
    if (json && typeof json === "object" && !Array.isArray(json)) {
      const err = json as { error?: string | number; errors?: unknown; message?: string };
      if (err.error != null || err.errors != null) {
        throw new Error(str(err.message || err.error) || `Forum-Auto ошибка ${String(err.error)}`);
      }
    }
    return json;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Timeout: Forum-Auto не ответил вовремя");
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

export function forumRowsToOffers(supplier: Supplier, rows: ForumGoodsRow[]): Offer[] {
  const now = new Date().toISOString();
  return rows
    .map((row) => {
      const sku = str(row.art).replace(/\s+/g, "");
      if (!sku) return null;
      const gid = str(row.gid);
      return {
        id: offerKey(supplier.id, sku, gid || str(row.whse) || "forum"),
        supplierId: supplier.id,
        sku,
        brand: str(row.brand) || "—",
        name: str(row.name) || sku,
        displayName: "",
        oem: normalizeSku(sku),
        crossOems: [],
        category: "Расходники",
        price: num(row.price),
        currency: "RUB",
        stock: num(row.num),
        warehouse: str(row.whse) || "Forum-Auto",
        multiplicity: Math.max(1, num(row.kr, 1) || 1),
        deliveryDays: Math.max(0, Math.round(num(row.d_deliv, supplier.deliveryDaysMoscow || 2))),
        guid: gid,
        stockId: gid,
        vendorCode: sku,
        updatedAt: now,
        source: "api" as const,
      };
    })
    .filter(Boolean) as Offer[];
}

export async function forumProbe(supplier: Supplier) {
  const login = supplier.apiKey.trim();
  const pass = supplier.apiKey2.trim();
  const json = await forumGet("clientinfo", login, pass, {}, supplier.apiUrl, supplier.id);
  return {
    ok: true,
    message: "Live OK: Forum-Auto clientinfo",
    raw: json,
    supplier: {
      ...supplier,
      apiUrl: normalizeForumBaseUrl(supplier.apiUrl),
      adapter: "forum" as const,
      apiKind: "forum-json" as const,
      authMode: "header" as const,
    },
  };
}

export async function forumSearch(
  supplier: Supplier,
  query: string,
): Promise<{ offers: Offer[]; message?: string; live: boolean }> {
  const fileHits = await searchCatalog(supplier, query, 80);
  const art = query.trim().replace(/\s+/g, "");
  if (!art) return { offers: fileHits, live: false, message: "Пустой запрос" };
  if (!supplier.apiKey.trim() || !supplier.apiKey2.trim()) {
    return { offers: fileHits, live: false, message: fileHits.length ? undefined : "Нет login/pass Forum-Auto" };
  }
  try {
    const json = await forumGet(
      "listgoods",
      supplier.apiKey,
      supplier.apiKey2,
      { art, cross: "1" },
      supplier.apiUrl,
      supplier.id,
    );
    const rows = asArray<ForumGoodsRow>(json);
    const live = forumRowsToOffers(supplier, rows);
    const map = new Map<string, Offer>();
    for (const offer of [...live, ...fileHits]) {
      if (!map.has(offer.id)) map.set(offer.id, offer);
    }
    return {
      offers: Array.from(map.values()).sort((a, b) => a.price - b.price || a.deliveryDays - b.deliveryDays),
      live: true,
      message: live.length ? undefined : "listgoods: пусто",
    };
  } catch (error) {
    return {
      offers: fileHits,
      live: false,
      message: error instanceof Error ? error.message : "Forum-Auto недоступен",
    };
  }
}
