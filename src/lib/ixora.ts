import { XMLParser } from "fast-xml-parser";
import { IXORA_API_BASE } from "@/lib/constants";
import { offerKey, normalizeSku } from "@/lib/format";
import { searchCatalog } from "@/lib/file-catalog";
import { resolveSafeUrl } from "@/lib/safe-fetch";
import { captureSupplierResponse, classifyFetchError } from "@/lib/supplier-debug-log";
import type { Offer, Supplier } from "@/lib/types";

const TIMEOUT_MS = 25_000;
const SOAP_NS = "http://ws.ixora-auto.ru/";

const parser = new XMLParser({
  ignoreAttributes: true,
  removeNSPrefix: true,
  trimValues: true,
  parseTagValue: false,
  isArray: (name) => name === "DetailInfo" || name === "detailInfo",
});

function asArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === "object") return [value as T];
  return [];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function deepFind(value: unknown, names: string[]): unknown {
  const record = asRecord(value);
  if (!record) return undefined;
  for (const name of names) {
    if (name in record) return record[name];
  }
  for (const child of Object.values(record)) {
    const found = deepFind(child, names);
    if (found !== undefined) return found;
  }
  return undefined;
}

function num(value: unknown, fallback = 0) {
  const n = typeof value === "number" ? value : Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
}

function str(value: unknown) {
  if (value == null) return "";
  if (typeof value === "object") return "";
  return String(value).trim();
}

function xmlEscape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function isIxoraSupplier(supplier: Supplier) {
  return (
    supplier.adapter === "ixora" ||
    supplier.apiKind === "ixora-soap" ||
    supplier.presetId === "ixora" ||
    /ixora|иксора/i.test(`${supplier.name} ${supplier.code}`)
  );
}

export function normalizeIxoraBaseUrl(base?: string) {
  let root = (base || IXORA_API_BASE).trim().replace(/\/+$/, "");
  if (!root) root = IXORA_API_BASE;
  root = root.replace(/^http:\/\//i, "https://");
  if (/^https:\/\/ws\.ixora-auto\.ru\/?$/i.test(root)) root = IXORA_API_BASE;
  root = root.replace(/\/(Find|TestService|FindExt)\/?$/i, "");
  return root.replace(/\/+$/, "");
}

async function ixoraSoap(
  action: "Find" | "TestService",
  bodyInner: string,
  baseUrl: string,
  secrets: string[],
  supplierId?: string,
) {
  const endpoint = normalizeIxoraBaseUrl(baseUrl);
  const origin = new URL("https://ws.ixora-auto.ru");
  const target = await resolveSafeUrl(endpoint, origin);
  const envelope = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tns="${SOAP_NS}">
  <soap:Body>
    <tns:${action}>${bodyInner}</tns:${action}>
  </soap:Body>
</soap:Envelope>`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    await captureSupplierResponse({
      supplierId,
      label: `ixora ${action} request`,
      kind: "soap-xml",
      body: envelope,
      secrets,
      meta: { url: target.toString() },
    });
    const response = await fetch(target, {
      method: "POST",
      headers: {
        "Content-Type": "text/xml; charset=utf-8",
        SOAPAction: `"${SOAP_NS}${action}"`,
      },
      body: envelope,
      cache: "no-store",
      signal: controller.signal,
    });
    const text = await response.text();
    await captureSupplierResponse({
      supplierId,
      label: `ixora ${action} response`,
      kind: "soap-xml",
      body: text,
      secrets,
      meta: { url: target.toString(), status: response.status, ok: response.ok },
    });
    if (!response.ok) {
      throw new Error(`Ixora ${action} ответил ${response.status}`);
    }
    return parser.parse(text) as unknown;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Timeout: Ixora не ответил вовремя");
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

export function parseIxoraDetails(raw: unknown): Record<string, unknown>[] {
  const list = deepFind(raw, ["DetailInfo", "detailInfo"]);
  if (list !== undefined) {
    return asArray<Record<string, unknown>>(list).map((item) => asRecord(item) ?? {});
  }
  const result = deepFind(raw, ["FindResult", "FindExtResult"]);
  const nested = asRecord(result);
  if (nested) {
    const inner = nested.DetailInfo ?? nested.detailInfo;
    if (inner !== undefined) {
      return asArray<Record<string, unknown>>(inner).map((item) => asRecord(item) ?? {});
    }
  }
  return [];
}

export function ixoraRowsToOffers(supplier: Supplier, rows: Record<string, unknown>[]): Offer[] {
  const now = new Date().toISOString();
  return rows
    .map((row) => {
      const sku = str(row.number ?? row.Number).replace(/\s+/g, "");
      if (!sku) return null;
      const orderRef = str(row.orderreference ?? row.OrderReference);
      return {
        id: offerKey(supplier.id, sku, orderRef || str(row.region) || "ixora"),
        supplierId: supplier.id,
        sku,
        brand: str(row.maker ?? row.Maker) || "—",
        name: str(row.name ?? row.Name) || sku,
        displayName: "",
        oem: normalizeSku(sku),
        crossOems: [],
        category: "Расходники",
        price: num(row.price ?? row.Price ?? row.pricedestination),
        currency: "RUB",
        stock: num(row.quantity ?? row.Quantity),
        warehouse: str(row.region ?? row.Region) || "Ixora",
        multiplicity: Math.max(1, num(row.lotquantity ?? row.LotQuantity, 1) || 1),
        deliveryDays: Math.max(0, Math.round(num(row.days ?? row.Days, supplier.deliveryDaysMoscow || 2))),
        guid: orderRef,
        stockId: orderRef,
        vendorCode: sku,
        updatedAt: now,
        source: "api" as const,
      };
    })
    .filter(Boolean) as Offer[];
}

export async function ixoraProbe(supplier: Supplier) {
  const auth = supplier.apiKey.trim();
  if (!auth) throw new Error("Для Ixora нужен AuthCode из кабинета");
  const inner = `<tns:AuthCode>${xmlEscape(auth)}</tns:AuthCode>`;
  try {
    await ixoraSoap("TestService", inner, supplier.apiUrl, [auth], supplier.id);
  } catch {
    // Some tenants lack TestService — Fall back to Find with nonsense article (auth vs empty)
    const findInner = [
      `<tns:Number>__SADPARTS_PROBE__</tns:Number>`,
      `<tns:Maker></tns:Maker>`,
      `<tns:StockOnly>false</tns:StockOnly>`,
      `<tns:SubstFilter>All</tns:SubstFilter>`,
      `<tns:AuthCode>${xmlEscape(auth)}</tns:AuthCode>`,
    ].join("");
    await ixoraSoap("Find", findInner, supplier.apiUrl, [auth], supplier.id);
  }
  return {
    ok: true,
    message: "Live OK: Ixora TestService/Find",
    supplier: {
      ...supplier,
      apiUrl: normalizeIxoraBaseUrl(supplier.apiUrl),
      adapter: "ixora" as const,
      apiKind: "ixora-soap" as const,
      authMode: "header" as const,
    },
  };
}

export async function ixoraSearch(
  supplier: Supplier,
  query: string,
): Promise<{ offers: Offer[]; message?: string; live: boolean }> {
  const fileHits = await searchCatalog(supplier, query, 80);
  const trimmed = query.trim();
  if (!trimmed) return { offers: fileHits, live: false, message: "Пустой запрос" };
  if (!supplier.apiKey.trim()) {
    return { offers: fileHits, live: false, message: fileHits.length ? undefined : "Нет AuthCode Ixora" };
  }
  const parts = trimmed.split(/\s+/);
  const maker = parts.length >= 2 ? parts[0] : "";
  const number = parts.length >= 2 ? parts.slice(1).join("") : trimmed.replace(/\s+/g, "");
  try {
    const auth = supplier.apiKey.trim();
    const inner = [
      `<tns:Number>${xmlEscape(number)}</tns:Number>`,
      `<tns:Maker>${xmlEscape(maker)}</tns:Maker>`,
      `<tns:StockOnly>false</tns:StockOnly>`,
      `<tns:SubstFilter>All</tns:SubstFilter>`,
      `<tns:AuthCode>${xmlEscape(auth)}</tns:AuthCode>`,
    ].join("");
    const raw = await ixoraSoap("Find", inner, supplier.apiUrl, [auth], supplier.id);
    const live = ixoraRowsToOffers(supplier, parseIxoraDetails(raw));
    const map = new Map<string, Offer>();
    for (const offer of [...live, ...fileHits]) {
      if (!map.has(offer.id)) map.set(offer.id, offer);
    }
    return {
      offers: Array.from(map.values()).sort((a, b) => a.price - b.price || a.deliveryDays - b.deliveryDays),
      live: true,
      message: live.length ? undefined : "Find: пусто",
    };
  } catch (error) {
    return {
      offers: fileHits,
      live: false,
      message: error instanceof Error ? error.message : "Ixora недоступна",
    };
  }
}
