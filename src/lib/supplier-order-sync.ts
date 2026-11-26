/**
 * Подтянуть внешние статусы поставщика в позиции заказа (get_orders / GetOrders).
 */

import { autoeuroGetOrders, isAutoeuroSupplier } from "@/lib/autoeuro";
import { isRosskoSupplier, rosskoOrders } from "@/lib/rossko";
import { stampLineStatuses, type OrderPipelineCode } from "@/lib/order-status";
import { mapSupplierStatus } from "@/lib/supplier-status-map";
import type { Order, OrderLine, PublicUser, Supplier } from "@/lib/types";

function pickExternalStatus(row: Record<string, unknown>): string {
  const keys = [
    "status_id",
    "statusId",
    "status_code",
    "statusCode",
    "status",
    "status_name",
    "statusName",
    "State",
    "state",
  ];
  for (const key of keys) {
    const value = row[key];
    if (value != null && String(value).trim()) return String(value).trim();
  }
  return "";
}

function offerToken(line: OrderLine) {
  return String(line.stockId || line.guid || "").trim();
}

function rowMatchesLine(row: Record<string, unknown>, line: OrderLine) {
  const token = offerToken(line);
  if (!token) return false;
  const candidates = [
    row.offer_key,
    row.offerKey,
    row.guid,
    row.partnumber,
    row.sku,
    row.code,
    row.article,
  ].map((item) => String(item ?? "").trim());
  if (candidates.some((item) => item && item === token)) return true;
  const sku = line.sku.replace(/\s+/g, "").toUpperCase();
  return candidates.some(
    (item) => item && item.replace(/\s+/g, "").toUpperCase() === sku,
  );
}

function applyMappedToLines(
  order: Order,
  supplier: Supplier,
  rows: Record<string, unknown>[],
  actor?: PublicUser,
): { order: Order; updated: number } {
  let updated = 0;
  let lines = order.lines;
  const supplierLines = lines.filter((line) => line.supplierId === supplier.id);

  if (!supplierLines.length || !rows.length) {
    return { order, updated: 0 };
  }

  // 1) точечный матч по offer_key / sku
  for (const line of supplierLines) {
    const row = rows.find((item) => rowMatchesLine(item, line));
    if (!row) continue;
    const external = pickExternalStatus(row);
    if (!external) continue;
    const mapped = mapSupplierStatus(supplier, external);
    if (mapped === (line.status as OrderPipelineCode | undefined)) continue;
    lines = stampLineStatuses(lines, [line.id], mapped, {
      userId: actor?.id,
      note: `sync:${external}`,
    });
    updated += 1;
  }

  // 2) если точечных нет — общий статус первой строки на все незакрытые позиции поставщика
  if (updated === 0) {
    const external = pickExternalStatus(rows[0]);
    if (external) {
      const mapped = mapSupplierStatus(supplier, external);
      const ids = supplierLines
        .filter((line) => line.status !== "vydano" && line.status !== "otkaz" && line.status !== "snyat")
        .map((line) => line.id);
      if (ids.length) {
        lines = stampLineStatuses(lines, ids, mapped, {
          userId: actor?.id,
          note: `sync-order:${external}`,
        });
        updated = ids.length;
      }
    }
  }

  if (!updated) return { order, updated: 0 };

  const next: Order = {
    ...order,
    lines,
    externalStatus: pickExternalStatus(rows[0]) || order.externalStatus,
    updatedAt: new Date().toISOString(),
  };
  return { order: next, updated };
}

/** Синк АвтоЕвро get_orders → позиции. */
export async function syncAutoeuroOrderStatuses(
  order: Order,
  supplier: Supplier,
  actor?: PublicUser,
): Promise<{ order: Order; updated: number; rawCount: number }> {
  if (!isAutoeuroSupplier(supplier)) {
    return { order, updated: 0, rawCount: 0 };
  }
  const ids = (order.externalIds ?? []).filter(Boolean);
  const rows = await autoeuroGetOrders(supplier, ids.length ? { orders: ids } : undefined);
  const asRecords = rows as Record<string, unknown>[];
  // развернуть вложенные items, если есть
  const flat: Record<string, unknown>[] = [];
  for (const row of asRecords) {
    flat.push(row);
    const items = row.items ?? row.parts ?? row.positions;
    if (Array.isArray(items)) {
      for (const item of items) {
        if (item && typeof item === "object") {
          flat.push({ ...row, ...(item as Record<string, unknown>) });
        }
      }
    }
  }
  const result = applyMappedToLines(order, supplier, flat, actor);
  return { ...result, rawCount: asRecords.length };
}

/** Синк Росско GetOrders → позиции. */
export async function syncRosskoOrderStatuses(
  order: Order,
  supplier: Supplier,
  actor?: PublicUser,
): Promise<{ order: Order; updated: number; rawCount: number }> {
  if (!isRosskoSupplier(supplier)) {
    return { order, updated: 0, rawCount: 0 };
  }
  const ids = (order.externalIds ?? []).filter(Boolean);
  if (!ids.length) return { order, updated: 0, rawCount: 0 };
  const result = await rosskoOrders(supplier, ids);
  const orders = result.orders ?? [];
  const flat: Record<string, unknown>[] = [];
  for (const entry of orders) {
    flat.push({
      status: entry.paymentStatus,
      id: entry.id,
    });
    for (const part of entry.parts ?? []) {
      flat.push({
        guid: part.guid,
        partnumber: part.partnumber,
        sku: part.partnumber,
        status: part.status,
        status_id: part.status,
      });
    }
  }
  const applied = applyMappedToLines(order, supplier, flat, actor);
  return { ...applied, rawCount: orders.length };
}

export async function syncOrderSupplierStatuses(
  order: Order,
  suppliers: Supplier[],
  actor?: PublicUser,
): Promise<{ order: Order; updated: number; details: string[] }> {
  let current = order;
  let updated = 0;
  const details: string[] = [];

  for (const supplier of suppliers) {
    const hasLines = current.lines.some((line) => line.supplierId === supplier.id);
    if (!hasLines) continue;

    if (isAutoeuroSupplier(supplier)) {
      const result = await syncAutoeuroOrderStatuses(current, supplier, actor);
      current = result.order;
      updated += result.updated;
      details.push(`АвтоЕвро: ${result.updated} поз. (raw ${result.rawCount})`);
    } else if (isRosskoSupplier(supplier)) {
      const result = await syncRosskoOrderStatuses(current, supplier, actor);
      current = result.order;
      updated += result.updated;
      details.push(`Росско: ${result.updated} поз. (raw ${result.rawCount})`);
    }
  }

  return { order: current, updated, details };
}
