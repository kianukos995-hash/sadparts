import { DEMO_KEYS, ROSSKO_API_BASE } from "@/lib/constants";
import { offerKey, normalizeSku } from "@/lib/format";
import { mergeCrosses } from "@/lib/cross-catalog";
import { searchCatalog } from "@/lib/file-catalog";
import { uniqueUrls } from "@/lib/media";
import {
  checkoutPartnumber,
  clipRosskoComment,
  isRosskoPickupDelivery,
  normalizeRosskoBaseUrl,
  rosskoGetBrokenWave,
  rosskoGetCheckout,
  rosskoGetCheckoutDetails,
  rosskoGetDeliveryDetails,
  rosskoGetOrders,
  rosskoGetSearch,
  rosskoGetSettlements,
  type RosskoCheckoutInput,
  type RosskoPart,
} from "@/lib/rossko-soap";
import type { Offer, Order, OrderLine, Supplier } from "@/lib/types";

export function isRosskoSupplier(supplier: Supplier) {
  return (
    supplier.adapter === "rossko" ||
    supplier.code === "ROSSKO" ||
    supplier.demoSlug === "rossko" ||
    supplier.name.toLowerCase().includes("росс")
  );
}

export function isRosskoDemo(supplier: Supplier) {
  return supplier.apiKey === DEMO_KEYS.rossko || supplier.apiKey2 === DEMO_KEYS.rossko2;
}

function keys(supplier: Supplier) {
  const key1 = supplier.apiKey.trim();
  const key2 = supplier.apiKey2.trim();
  if (!key1 || !key2) {
    throw new Error("Для Росско нужны оба ключа: KEY1 и KEY2 из личного кабинета.");
  }
  return { key1, key2, base: normalizeRosskoBaseUrl(supplier.apiUrl || ROSSKO_API_BASE) };
}

function requireLive(supplier: Supplier) {
  if (isRosskoDemo(supplier)) {
    throw new Error("Демо-ключи Росско отключены. Укажите KEY1 и KEY2 из кабинета api.rossko.ru.");
  }
}

/**
 * GetSearch отдаёт аналоги вложенными Part.crosses со своими stocks.
 * Как на сайте Росско: разворачиваем кроссы в отдельные строки (цена/срок/наличие),
 * а не только в crossOems у искомого артикула.
 */
export function rosskoPartsToOffers(supplier: Supplier, parts: RosskoPart[]): Offer[] {
  const now = new Date().toISOString();
  const offers: Offer[] = [];
  const seen = new Set<string>();

  function walk(part: RosskoPart, opts: { analog: boolean; rootSkus: string[] }) {
    const sku = part.partnumber.replace(/\s+/g, "");
    if (!sku) return;
    const nestedCrossSkus = part.crosses.map((item) => item.partnumber.replace(/\s+/g, "")).filter(Boolean);
    const crosses = mergeCrosses("", [...opts.rootSkus, ...nestedCrossSkus]);
    const stocks = part.stocks.length
      ? part.stocks
      : [
          {
            id: "",
            price: 0,
            count: 0,
            multiplicity: 1,
            type: 0,
            delivery: supplier.deliveryDaysMoscow || 0,
            description: "",
          },
        ];
    const baseName = part.name || sku;
    for (const stock of stocks) {
      const id = offerKey(supplier.id, part.guid || sku, stock.id || `${sku}:empty`);
      if (seen.has(id)) continue;
      seen.add(id);
      offers.push({
        id,
        supplierId: supplier.id,
        sku,
        brand: part.brand || "—",
        name: opts.analog ? `${baseName} · аналог` : baseName,
        displayName: "",
        oem: part.guid.toUpperCase().startsWith("NS") ? "" : normalizeSku(part.guid) || sku,
        crossOems: crosses.filter((code) => normalizeSku(code) !== normalizeSku(sku)),
        category: "Расходники",
        price: stock.price,
        currency: "RUB",
        stock: stock.count,
        warehouse: stock.description || stock.id || "Росско",
        multiplicity: stock.multiplicity || 1,
        deliveryDays: Number.isFinite(stock.delivery) ? stock.delivery : supplier.deliveryDaysMoscow || 0,
        guid: part.guid,
        stockId: stock.id,
        vendorCode: sku.includes("@") ? sku.split("@")[1] : "",
        notes: opts.analog ? "аналог" : undefined,
        updatedAt: now,
        source: "api",
      });
    }
    const nextRoots = opts.analog ? opts.rootSkus : [sku, ...opts.rootSkus];
    for (const cross of part.crosses) {
      walk(cross, { analog: true, rootSkus: nextRoots });
    }
  }

  for (const part of parts) {
    walk(part, { analog: false, rootSkus: [] });
  }
  return offers;
}

export async function rosskoDetails(supplier: Supplier) {
  requireLive(supplier);
  const { key1, key2, base } = keys(supplier);
  return rosskoGetCheckoutDetails(key1, key2, base);
}

/**
 * Docs: GetSearch/GetCheckout need delivery_id; address_id required unless pickup.
 * Prefer самовывоз (000000001) so search works without address.
 */
export async function ensureRosskoDelivery(supplier: Supplier) {
  const httpsUrl = normalizeRosskoBaseUrl(supplier.apiUrl || ROSSKO_API_BASE);
  let next: Supplier = {
    ...supplier,
    apiUrl: httpsUrl,
    adapter: "rossko",
  };

  if (next.rosskoDeliveryId) {
    if (
      !isRosskoPickupDelivery(next.rosskoDeliveryId) &&
      !next.rosskoAddressId?.trim()
    ) {
      const details = await rosskoDetails(next);
      if (!details.success) throw new Error(details.message || "GetCheckoutDetails не удался");
      const addr =
        details.addresses.find((item) => item.deliveryIds.includes(next.rosskoDeliveryId!)) ??
        details.addresses[0];
      if (!addr) {
        throw new Error(
          "Для выбранной доставки нужен address_id. Добавьте адрес в ЛК Росско или выберите самовывоз.",
        );
      }
      next = { ...next, rosskoAddressId: String(addr.id) };
    }
    return next;
  }

  const details = await rosskoDetails(next);
  if (!details.success) throw new Error(details.message || "GetCheckoutDetails не удался");
  const pickup =
    details.deliveries.find((item) => /самовывоз|pickup/i.test(item.name)) ??
    details.deliveries.find((item) => item.id === "000000001") ??
    details.deliveries[0];
  if (!pickup) throw new Error("В кабинете Росско нет способов доставки (GetCheckoutDetails)");
  const needAddress = !isRosskoPickupDelivery(pickup.id) && !/самовывоз|pickup/i.test(pickup.name);
  const addr = needAddress
    ? details.addresses.find((item) => item.deliveryIds.includes(pickup.id)) ?? details.addresses[0]
    : details.addresses[0];
  return {
    ...next,
    rosskoDeliveryId: pickup.id,
    rosskoAddressId: next.rosskoAddressId || (addr ? String(addr.id) : ""),
  };
}

export async function rosskoSearch(
  supplier: Supplier,
  query: string,
): Promise<{ offers: Offer[]; message?: string; live: boolean }> {
  const fileHits = await searchCatalog(supplier, query, 80);
  if (isRosskoDemo(supplier)) {
    return {
      offers: fileHits,
      live: false,
      message: fileHits.length ? undefined : "Нет рабочих ключей Росско и нет файла прайса",
    };
  }
  try {
    const ready = await ensureRosskoDelivery(supplier);
    const { key1, key2, base } = keys(ready);
    const result = await rosskoGetSearch(
      key1,
      key2,
      query,
      ready.rosskoDeliveryId || "000000001",
      ready.rosskoAddressId || undefined,
      base,
    );
    const live = rosskoPartsToOffers(ready, result.parts);
    return {
      offers: mergeOffers([...live, ...fileHits]),
      live: true,
      message: result.message || (result.success ? undefined : "Ничего не найдено"),
    };
  } catch (error) {
    return {
      offers: fileHits,
      live: false,
      message: error instanceof Error ? error.message : "GetSearch недоступен, показан прайс с диска",
    };
  }
}

function mergeOffers(offers: Offer[]) {
  const map = new Map<string, Offer>();
  for (const offer of offers) {
    const current = map.get(offer.id);
    if (!current || (offer.source === "api" && current.source !== "api")) {
      map.set(offer.id, {
        ...offer,
        specs: offer.specs && Object.keys(offer.specs).length ? offer.specs : current?.specs,
        images: uniqueUrls([...(current?.images ?? []), ...(offer.images ?? [])]),
      });
    } else if (!current) map.set(offer.id, offer);
  }
  return Array.from(map.values()).sort((a, b) => a.price - b.price || a.deliveryDays - b.deliveryDays);
}

export async function rosskoResolveLines(supplier: Supplier, lines: OrderLine[]): Promise<OrderLine[]> {
  const next: OrderLine[] = [];
  for (const line of lines) {
    if (line.stockId) {
      next.push(line);
      continue;
    }
    const query = line.guid || `${line.brand} ${line.sku.split("@")[0]}`;
    const found = await rosskoSearch(supplier, query);
    const article = normalizeSku(line.sku.split("@")[0]);
    const match =
      found.offers.find(
        (offer) =>
          offer.stockId &&
          (normalizeSku(offer.guid || "") === normalizeSku(line.guid || "") ||
            normalizeSku(offer.sku.split("@")[0]) === article),
      ) ?? found.offers.find((offer) => offer.stockId);
    next.push(
      match
        ? {
            ...line,
            sku: match.sku || line.sku,
            guid: match.guid || line.guid,
            stockId: match.stockId,
            buyPrice: match.price || line.buyPrice,
            warehouse: match.warehouse || line.warehouse,
          }
        : line,
    );
  }
  return next;
}

export async function rosskoCheckout(supplier: Supplier, input: RosskoCheckoutInput) {
  requireLive(supplier);
  const ready = await ensureRosskoDelivery(supplier);
  const { key1, key2, base } = keys(ready);
  return rosskoGetCheckout(
    key1,
    key2,
    {
      ...input,
      deliveryId: input.deliveryId || ready.rosskoDeliveryId || "",
      addressId: input.addressId || ready.rosskoAddressId,
      comment: clipRosskoComment(input.comment),
    },
    base,
  );
}

export async function rosskoOrders(
  supplier: Supplier,
  orderIds: string[] = [],
  extra?: { limit?: number; type?: number; startDate?: string; endDate?: string },
) {
  requireLive(supplier);
  const { key1, key2, base } = keys(supplier);
  return rosskoGetOrders(key1, key2, orderIds, extra?.limit ?? 20, base, {
    type: extra?.type,
    startDate: extra?.startDate,
    endDate: extra?.endDate,
  });
}

/** GetDeliveryDetails — waves for a date + address_id */
export async function rosskoDeliveryDetails(supplier: Supplier, date: string, addressId?: string) {
  requireLive(supplier);
  const ready = await ensureRosskoDelivery(supplier);
  const addr = addressId || ready.rosskoAddressId;
  if (!addr) throw new Error("GetDeliveryDetails: нужен address_id из GetCheckoutDetails");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error("GetDeliveryDetails: date в формате Y-m-d");
  }
  const { key1, key2, base } = keys(ready);
  return rosskoGetDeliveryDetails(key1, key2, date, addr, base);
}

/** GetSettlements — balance / invoices */
export async function rosskoSettlements(
  supplier: Supplier,
  extra?: {
    contractor?: string;
    offset?: number;
    startDate?: string;
    endDate?: string;
    status?: string;
  },
) {
  requireLive(supplier);
  const { key1, key2, base } = keys(supplier);
  return rosskoGetSettlements(key1, key2, base, extra);
}

/** GetBrokenWave — list or unlock blocked delivery waves */
export async function rosskoBrokenWave(supplier: Supplier, guidList: string[] = []) {
  requireLive(supplier);
  const { key1, key2, base } = keys(supplier);
  return rosskoGetBrokenWave(key1, key2, guidList, base);
}

export function orderLinesToRosskoParts(lines: OrderLine[]) {
  return lines.map((line) => ({
    partnumber: checkoutPartnumber(line.sku, line.vendorCode),
    brand: line.brand,
    stock: line.stockId || "",
    count: line.qty,
  }));
}

export function filterRosskoLines(order: Order, supplierId: string) {
  return order.lines.filter((line) => line.supplierId === supplierId);
}
