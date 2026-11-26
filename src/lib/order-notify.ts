import { buildClientInvoice } from "@/lib/invoice";
import { priceOrder } from "@/lib/order-price";
import {
  isTerminalStatus,
  ORDER_PIPELINE_CODES,
  stampLineStatuses,
  STATUS_AFTER_ADMIN_ACCEPT,
  STATUS_AFTER_CLIENT_SUBMIT,
  STATUS_ISSUED,
  STATUS_READY_FOR_PICKUP,
  STATUS_SHIPPED,
  type OrderPipelineCode,
} from "@/lib/order-status";
import { clientNavOnly, isDeskRole } from "@/lib/scope";
import { readSettings, readStore, upsertOrder } from "@/lib/server-store";
import { sendTelegramDocument, sendTelegramMessage } from "@/lib/telegram";
import type { AppSettings, Client, Order, PublicUser } from "@/lib/types";

export function formatNewOrderAdminMessage(
  order: Order,
  client: Client | null | undefined,
  settings: Pick<AppSettings, "priceBands" | "markupPercent">,
  actor?: PublicUser | null,
) {
  const priced = priceOrder(
    order,
    client,
    settings.priceBands,
    order.markupPercent || settings.markupPercent,
  );
  const lines = priced.lines
    .slice(0, 12)
    .map((line) => `• ${line.sku} × ${line.qty} = ${line.sum.toFixed(2)} ₽`)
    .join("\n");
  const more =
    priced.lines.length > 12 ? `\n…ещё ${priced.lines.length - 12} поз.` : "";
  const who =
    client?.name ||
    actor?.name ||
    actor?.email ||
    "Без клиента";
  const role = actor?.role ? ` (${actor.role})` : "";
  return [
    `🆕 Новый заказ ${order.number}`,
    `Клиент: ${who}${role}`,
    `Статус: ${STATUS_AFTER_CLIENT_SUBMIT}`,
    `Позиций: ${priced.lines.length}`,
    `Сумма: ${priced.totals.sell.toFixed(2)} ₽`,
    lines + more,
  ].join("\n");
}

/** Уведомить админа (telegramNotifyChatId) о готовом заказе. Без токена/чата — no-op. */
export async function notifyAdminNewOrder(
  order: Order,
  actor?: PublicUser | null,
): Promise<{ sent: boolean; reason?: string }> {
  const settings = await readSettings();
  const token = settings.telegramToken.trim();
  const chatId = settings.telegramNotifyChatId.trim();
  if (!token) return { sent: false, reason: "telegram_not_configured" };
  if (!chatId) return { sent: false, reason: "notify_chat_missing" };

  const store = await readStore();
  const client = store.clients.find((item) => item.id === order.clientId);
  const text = formatNewOrderAdminMessage(order, client, settings, actor);
  try {
    const invoice = await buildClientInvoice(order, client, settings);
    await sendTelegramDocument(token, chatId, invoice.buffer, invoice.filename, text.slice(0, 1024));
  } catch {
    await sendTelegramMessage(token, chatId, text);
  }
  return { sent: true };
}

/** Провести заказ → processing + опционально уведомить админа. */
export async function submitOrderForProcessing(
  orderId: string,
  actor: PublicUser,
): Promise<{ order: Order; notify: { sent: boolean; reason?: string } }> {
  const store = await readStore();
  const prev = store.orders.find((item) => item.id === orderId);
  if (!prev) {
    const error = new Error("Заказ не найден");
    (error as Error & { status: number }).status = 404;
    throw error;
  }
  if (prev.lines.length === 0) {
    const error = new Error("В заказе нет позиций");
    (error as Error & { status: number }).status = 400;
    throw error;
  }
  if (prev.status !== "draft" && prev.status !== "assembled") {
    // уже в пайплайне — не дублируем склад, только можно дослать уведомление
    if (prev.status === STATUS_AFTER_CLIENT_SUBMIT) {
      const notify = await notifyAdminNewOrder(prev, actor).catch((err: unknown) => ({
        sent: false,
        reason: err instanceof Error ? err.message : "notify_failed",
      }));
      return { order: prev, notify };
    }
    const error = new Error("Заказ уже проведён");
    (error as Error & { status: number }).status = 400;
    throw error;
  }

  const stamped = stampLineStatuses(prev.lines, "all", STATUS_AFTER_CLIENT_SUBMIT, {
    userId: actor.id,
    note: "submit",
  });
  const next: Order = {
    ...prev,
    status: STATUS_AFTER_CLIENT_SUBMIT,
    postedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    lines: stamped,
  };
  await upsertOrder(next, actor);
  const notify = await notifyAdminNewOrder(next, actor).catch((err: unknown) => ({
    sent: false,
    reason: err instanceof Error ? err.message : "notify_failed",
  }));
  return { order: next, notify };
}

/** Админ/менеджер: processing → commit («в работу»). */
export async function acceptIncomingOrder(
  orderId: string,
  actor: PublicUser,
): Promise<Order> {
  const store = await readStore();
  const prev = store.orders.find((item) => item.id === orderId);
  if (!prev) {
    const error = new Error("Заказ не найден");
    (error as Error & { status: number }).status = 404;
    throw error;
  }
  if (prev.status !== STATUS_AFTER_CLIENT_SUBMIT && prev.status !== "assembled") {
    const error = new Error("Принимать можно только входящие (processing)");
    (error as Error & { status: number }).status = 400;
    throw error;
  }
  const activeIds = prev.lines
    .filter((line) => !isTerminalStatus(line.status ?? prev.status))
    .map((line) => line.id);
  const stamped = stampLineStatuses(prev.lines, activeIds, STATUS_AFTER_ADMIN_ACCEPT, {
    userId: actor.id,
    note: "accept",
  });
  const next: Order = {
    ...prev,
    status: STATUS_AFTER_ADMIN_ACCEPT,
    updatedAt: new Date().toISOString(),
    lines: stamped,
  };
  await upsertOrder(next, actor);
  return next;
}

/** Desk: отметить готовым к выдаче (prishlo). */
export async function markOrderReadyForPickup(
  orderId: string,
  actor: PublicUser,
): Promise<Order> {
  const store = await readStore();
  const prev = store.orders.find((item) => item.id === orderId);
  if (!prev) {
    const error = new Error("Заказ не найден");
    (error as Error & { status: number }).status = 404;
    throw error;
  }
  if (prev.status === "draft") {
    const error = new Error("Сначала проведите заказ");
    (error as Error & { status: number }).status = 400;
    throw error;
  }
  if (prev.status === STATUS_ISSUED) {
    const error = new Error("Заказ уже выдан");
    (error as Error & { status: number }).status = 400;
    throw error;
  }
  const ids = prev.lines
    .filter((line) => !isTerminalStatus(line.status ?? prev.status))
    .map((line) => line.id);
  const stamped = stampLineStatuses(prev.lines, ids.length ? ids : "all", STATUS_READY_FOR_PICKUP, {
    userId: actor.id,
    note: "ready",
  });
  const next: Order = {
    ...prev,
    status: STATUS_READY_FOR_PICKUP,
    lines: stamped,
    updatedAt: new Date().toISOString(),
  };
  await upsertOrder(next, actor);
  return next;
}

/** Desk: отгрузка клиенту (transit) + трек. */
export async function shipOrderToClient(
  orderId: string,
  actor: PublicUser,
  input?: { carrier?: string; tracking?: string; addressId?: string },
): Promise<Order> {
  const store = await readStore();
  const prev = store.orders.find((item) => item.id === orderId);
  if (!prev) {
    const error = new Error("Заказ не найден");
    (error as Error & { status: number }).status = 404;
    throw error;
  }
  if (prev.status === "draft") {
    const error = new Error("Сначала проведите заказ");
    (error as Error & { status: number }).status = 400;
    throw error;
  }
  if (prev.status === STATUS_ISSUED) {
    const error = new Error("Заказ уже выдан");
    (error as Error & { status: number }).status = 400;
    throw error;
  }
  const ids = prev.lines
    .filter((line) => !isTerminalStatus(line.status ?? prev.status))
    .map((line) => line.id);
  const stamped = stampLineStatuses(prev.lines, ids.length ? ids : "all", STATUS_SHIPPED, {
    userId: actor.id,
    note: input?.tracking ? `ship:${input.tracking}` : "ship",
  });
  const next: Order = {
    ...prev,
    status: STATUS_SHIPPED,
    lines: stamped,
    shippedAt: new Date().toISOString(),
    shipmentCarrier: input?.carrier?.trim() || prev.shipmentCarrier,
    shipmentTracking: input?.tracking?.trim() || prev.shipmentTracking,
    shipmentAddressId: input?.addressId?.trim() || prev.shipmentAddressId,
    updatedAt: new Date().toISOString(),
  };
  await upsertOrder(next, actor);
  return next;
}

/** Desk: выдача клиенту (vydano). */
export async function issueOrderToClient(
  orderId: string,
  actor: PublicUser,
): Promise<Order> {
  const store = await readStore();
  const prev = store.orders.find((item) => item.id === orderId);
  if (!prev) {
    const error = new Error("Заказ не найден");
    (error as Error & { status: number }).status = 404;
    throw error;
  }
  if (prev.status === "draft") {
    const error = new Error("Сначала проведите заказ");
    (error as Error & { status: number }).status = 400;
    throw error;
  }
  if (prev.status === STATUS_ISSUED) {
    return prev;
  }
  const ids = prev.lines
    .filter((line) => {
      const st = line.status ?? prev.status;
      return st === STATUS_READY_FOR_PICKUP || !isTerminalStatus(st);
    })
    .map((line) => line.id);
  const stamped = stampLineStatuses(prev.lines, ids.length ? ids : "all", STATUS_ISSUED, {
    userId: actor.id,
    note: "issue",
  });
  const next: Order = {
    ...prev,
    status: STATUS_ISSUED,
    lines: stamped,
    issuedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await upsertOrder(next, actor);
  return next;
}

/** Смена статуса позиций (desk). */
export async function changeOrderLineStatuses(
  orderId: string,
  lineIds: string[],
  status: string,
  actor: PublicUser,
  note?: string,
): Promise<Order> {
  if (!isDeskRole(actor.role)) {
    const error = new Error("Недостаточно прав");
    (error as Error & { status: number }).status = 403;
    throw error;
  }
  if (!(ORDER_PIPELINE_CODES as readonly string[]).includes(status)) {
    const error = new Error("Неизвестный статус");
    (error as Error & { status: number }).status = 400;
    throw error;
  }
  if (!lineIds.length) {
    const error = new Error("Не выбраны позиции");
    (error as Error & { status: number }).status = 400;
    throw error;
  }
  const store = await readStore();
  const prev = store.orders.find((item) => item.id === orderId);
  if (!prev) {
    const error = new Error("Заказ не найден");
    (error as Error & { status: number }).status = 404;
    throw error;
  }
  if (clientNavOnly(actor.role)) {
    const error = new Error("Недостаточно прав");
    (error as Error & { status: number }).status = 403;
    throw error;
  }
  const known = new Set(prev.lines.map((line) => line.id));
  if (lineIds.some((id) => !known.has(id))) {
    const error = new Error("Позиция не из этого заказа");
    (error as Error & { status: number }).status = 400;
    throw error;
  }
  const stamped = stampLineStatuses(prev.lines, lineIds, status as OrderPipelineCode, {
    userId: actor.id,
    note: note || "manual",
  });
  const next: Order = {
    ...prev,
    lines: stamped,
    updatedAt: new Date().toISOString(),
  };
  await upsertOrder(next, actor);
  return next;
}
