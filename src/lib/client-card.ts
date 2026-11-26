import type { Client, MoneyMovement, Order } from "@/lib/types";
import {
  isDraftStatus,
  isPostedStatus,
  isTerminalStatus,
  orderStatusLabel,
  STATUS_AFTER_CLIENT_SUBMIT,
  STATUS_ISSUED,
  STATUS_READY_FOR_PICKUP,
} from "@/lib/order-status";
import { priceOrder } from "@/lib/order-price";
import type { PriceBand } from "@/lib/types";

export type ClientCardTab =
  | "main"
  | "pricing"
  | "addresses"
  | "garage"
  | "orders"
  | "shipments"
  | "docs"
  | "money"
  | "activity"
  | "links";

export const CLIENT_CARD_TABS: { id: ClientCardTab; label: string }[] = [
  { id: "main", label: "Основное" },
  { id: "pricing", label: "Цены" },
  { id: "addresses", label: "Адреса" },
  { id: "garage", label: "Гараж" },
  { id: "orders", label: "Заказы" },
  { id: "shipments", label: "Отгрузки" },
  { id: "docs", label: "Документы" },
  { id: "money", label: "Деньги" },
  { id: "activity", label: "Поиски" },
  { id: "links", label: "Связи" },
];

export function clientOrders(orders: Order[], clientId: string) {
  return orders
    .filter((order) => order.clientId === clientId)
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function clientMoney(movements: MoneyMovement[], clientId: string) {
  return movements
    .filter((item) => item.clientId === clientId)
    .slice()
    .sort((a, b) => b.at.localeCompare(a.at));
}

export function clientOrderKpis(
  orders: Order[],
  client: Client,
  bands: PriceBand[],
  fallbackMarkup: number,
) {
  const mine = clientOrders(orders, client.id);
  const drafts = mine.filter((order) => isDraftStatus(order.status));
  const incoming = mine.filter((order) => order.status === STATUS_AFTER_CLIENT_SUBMIT);
  const ready = mine.filter((order) => order.status === STATUS_READY_FOR_PICKUP);
  const issued = mine.filter((order) => order.status === STATUS_ISSUED);
  const active = mine.filter(
    (order) => isPostedStatus(order.status) && !isTerminalStatus(order.status),
  );
  let sellTotal = 0;
  let paidTotal = 0;
  for (const order of mine.filter((item) => isPostedStatus(item.status))) {
    const priced = priceOrder(order, client, bands, order.markupPercent || fallbackMarkup);
    sellTotal += priced.totals.sell;
    paidTotal += order.paidAmount ?? 0;
  }
  return {
    drafts: drafts.length,
    incoming: incoming.length,
    active: active.length,
    ready: ready.length,
    issued: issued.length,
    sellTotal,
    paidTotal,
    debt: Math.max(0, sellTotal - paidTotal),
    statusBreakdown: mine.reduce(
      (acc, order) => {
        const key = order.status;
        acc[key] = (acc[key] ?? 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    ),
  };
}

export function statusChipLabel(status: string) {
  return orderStatusLabel(status);
}
