import { findPriceOffer, queryPriceOffers } from "@/lib/catalog-query";
import { normalizeSku } from "@/lib/format";
import { clientSellPrice } from "@/lib/pricing";
import type { Client, Offer, Order, OrderLine, PriceBand, Supplier } from "@/lib/types";

export type LineChange = {
  line: OrderLine;
  current: Offer | null;
  priceChanged: boolean;
  stockChanged: boolean;
  stockShortage: boolean;
  daysChanged: boolean;
  missing: boolean;
  skuMismatch: boolean;
  offerMismatch: boolean;
  currentBuy?: number;
  currentStock?: number;
  currentDays?: number;
  currentSell?: number;
  reasons: string[];
};

export type FillPlan = {
  sku: string;
  qty: number;
  offers: { offer: Offer; take: number; sell: number }[];
  shortage: number;
};

/** Сравнение денег/цен из прайса — без ложных расхождений из‑за float. */
export const REPRICE_MONEY_EPS = 0.009;

export function repriceMoneyEqual(a: number, b: number) {
  return Math.abs(a - b) <= REPRICE_MONEY_EPS;
}

function orderLinePriceWas(line: OrderLine) {
  return line.snapshotSell != null ? line.snapshotSell : line.buyPrice;
}

function orderLinePriceNow(line: OrderLine, currentBuy: number, currentSell: number) {
  return line.snapshotSell != null ? currentSell : currentBuy;
}

function reasonsOf(change: Omit<LineChange, "reasons">): string[] {
  if (change.missing) return ["позиции нет в актуальном прайсе"];
  const out: string[] = [];
  if (change.skuMismatch) out.push("артикул не совпадает с прайсом");
  if (change.offerMismatch) out.push("склад или предложение изменились");
  if (change.stockShortage) {
    out.push(
      `не хватает: нужно ${change.line.qty}, в прайсе ${change.currentStock ?? 0}`,
    );
  } else if (change.stockChanged) {
    const from = change.line.snapshotStock;
    const to = change.currentStock ?? 0;
    if (from != null && from !== to) {
      out.push(`остаток ${from} → ${to}`);
    }
  }
  if (change.priceChanged) {
    const was = orderLinePriceWas(change.line);
    const now = orderLinePriceNow(
      change.line,
      change.currentBuy ?? 0,
      change.currentSell ?? change.currentBuy ?? 0,
    );
    if (!repriceMoneyEqual(was, now)) {
      out.push(`цена ${was} → ${now}`);
    }
  }
  if (change.daysChanged) out.push("срок изменился");
  return out;
}

function finalizeLineFlags(
  line: OrderLine,
  current: Offer,
  currentSell: number,
  skuMismatch: boolean,
): Omit<LineChange, "line" | "current" | "reasons"> {
  const offerMismatch = (current.warehouse || "") !== (line.warehouse || "");
  const wasPrice = orderLinePriceWas(line);
  const nowPrice = orderLinePriceNow(line, current.price, currentSell);
  const priceChanged = !repriceMoneyEqual(wasPrice, nowPrice);
  const stockShortage = current.stock < line.qty;
  const snapStock = line.snapshotStock;
  const stockChanged =
    stockShortage || (snapStock != null && current.stock !== snapStock);
  const daysChanged = (current.deliveryDays || 0) !== (line.deliveryDays || 0);

  return {
    missing: false,
    skuMismatch,
    offerMismatch,
    stockShortage,
    priceChanged,
    stockChanged,
    daysChanged,
    currentBuy: current.price,
    currentStock: current.stock,
    currentDays: current.deliveryDays,
    currentSell,
  };
}

export async function inspectOrderPrices(
  order: Order,
  suppliers: Supplier[],
  demoOffers: Offer[],
  bands: PriceBand[],
  fallbackMarkup: number,
  client?: Client | null,
) {
  const changes: LineChange[] = [];
  for (const line of order.lines) {
    let current = await findPriceOffer(suppliers, demoOffers, line.offerId);
    if (!current) {
      const search = await queryPriceOffers(suppliers, demoOffers, {
        q: line.sku,
        qField: "sku",
        pageSize: 20,
      });
      current =
        search.offers.find(
          (item) =>
            normalizeSku(item.sku) === normalizeSku(line.sku) &&
            item.supplierId === line.supplierId &&
            (item.warehouse || "") === (line.warehouse || ""),
        ) ??
        search.offers.find(
          (item) =>
            normalizeSku(item.sku) === normalizeSku(line.sku) && item.supplierId === line.supplierId,
        ) ??
        search.offers.find((item) => normalizeSku(item.sku) === normalizeSku(line.sku)) ??
        null;
    }
    if (!current) {
      const missing: LineChange = {
        line,
        current: null,
        priceChanged: true,
        stockChanged: true,
        stockShortage: true,
        daysChanged: true,
        missing: true,
        skuMismatch: true,
        offerMismatch: true,
        reasons: [],
      };
      missing.reasons = reasonsOf(missing);
      changes.push(missing);
      continue;
    }
    const currentSell = clientSellPrice(current.price, bands, fallbackMarkup, client);
    const skuMismatch = normalizeSku(current.sku) !== normalizeSku(line.sku);
    const flags = finalizeLineFlags(line, current, currentSell, skuMismatch);
    const change: LineChange = {
      line,
      current,
      ...flags,
      reasons: [],
    };
    change.reasons = reasonsOf(change);
    changes.push(change);
  }
  return changes;
}

export async function suggestFills(
  lines: OrderLine[],
  suppliers: Supplier[],
  demoOffers: Offer[],
  bands: PriceBand[],
  fallbackMarkup: number,
  client?: Client | null,
) {
  // Суммируем qty по артикулу — иначе в баннере дубли (09.9772.14 ×2 и т.п.).
  const bySku = new Map<string, { sku: string; qty: number }>();
  for (const line of lines) {
    const key = normalizeSku(line.sku);
    const prev = bySku.get(key);
    if (prev) prev.qty += line.qty;
    else bySku.set(key, { sku: line.sku, qty: line.qty });
  }

  const plans: FillPlan[] = [];
  for (const group of bySku.values()) {
    const search = await queryPriceOffers(suppliers, demoOffers, {
      q: group.sku,
      qField: "sku",
      inStock: true,
      pageSize: 40,
    });
    const same = search.offers
      .filter((item) => normalizeSku(item.sku) === normalizeSku(group.sku) && item.stock > 0)
      .sort((a, b) => a.price - b.price || b.stock - a.stock);
    let left = group.qty;
    const picked: FillPlan["offers"] = [];
    const used = new Set<string>();
    for (const offer of same) {
      if (left <= 0 || picked.length >= 2) break;
      if (used.has(offer.id)) continue;
      used.add(offer.id);
      const take = Math.min(left, Math.max(0, offer.stock));
      if (take <= 0) continue;
      picked.push({
        offer,
        take,
        sell: clientSellPrice(offer.price, bands, fallbackMarkup, client),
      });
      left -= take;
    }
    plans.push({ sku: group.sku, qty: group.qty, offers: picked, shortage: Math.max(0, left) });
  }
  return plans;
}

export function lineNeedsReprice(item: LineChange) {
  if (item.missing || item.skuMismatch) return true;
  if (item.offerMismatch || item.stockShortage || item.daysChanged) return true;
  if (item.priceChanged) {
    const was = orderLinePriceWas(item.line);
    const now = orderLinePriceNow(
      item.line,
      item.currentBuy ?? 0,
      item.currentSell ?? item.currentBuy ?? 0,
    );
    if (!repriceMoneyEqual(was, now)) return true;
  }
  if (item.stockChanged) {
    const from = item.line.snapshotStock;
    const to = item.currentStock ?? 0;
    if (item.stockShortage || (from != null && from !== to)) return true;
  }
  return item.reasons.length > 0;
}

export function needsReprice(changes: LineChange[]) {
  return changes.some(lineNeedsReprice);
}

export function matchesLiveCatalog(offer: Offer, change: LineChange) {
  if (normalizeSku(offer.sku) !== normalizeSku(change.line.sku)) return false;
  if (offer.stock < change.line.qty && offer.stock <= 0) return false;
  if (change.missing) return offer.stock > 0;
  if (change.offerMismatch || change.stockShortage) {
    return (
      offer.supplierId === change.line.supplierId &&
      (offer.warehouse || "") === (change.line.warehouse || "")
        ? offer.stock >= change.line.qty
        : offer.stock > 0
    );
  }
  return offer.stock > 0;
}
