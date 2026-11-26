import { NextRequest } from "next/server";
import {
  ensureRosskoDelivery,
  filterRosskoLines,
  isRosskoDemo,
  isRosskoSupplier,
  orderLinesToRosskoParts,
  rosskoBrokenWave,
  rosskoCheckout,
  rosskoDeliveryDetails,
  rosskoDetails,
  rosskoOrders,
  rosskoResolveLines,
  rosskoSearch,
  rosskoSettlements,
} from "@/lib/rossko";
import { readStore, upsertOrder, upsertSupplier } from "@/lib/server-store";
import type { Order, PublicUser, Supplier } from "@/lib/types";
import { fail, requireUser } from "@/lib/session";
import { canEditSupplier, supplierVisibleTo } from "@/lib/suppliers-scope";
import { isDeskRole } from "@/lib/scope";
import { classifyFetchError } from "@/lib/supplier-debug-log";

/**
 * Rossko SOAP v2.1 proxy — https://api.rossko.ru
 * actions: test|details|search|checkout|orders|delivery-details|settlements|broken-wave
 */
export async function POST(request: NextRequest) {
  let user: PublicUser;
  try {
    user = await requireUser(request);
  } catch (error) {
    return fail(error);
  }
  let body: {
    action?: string;
    supplierId?: string;
    query?: string;
    orderId?: string;
    deliveryId?: string;
    addressId?: string;
    paymentId?: number;
    requisiteId?: number;
    contactName?: string;
    contactPhone?: string;
    comment?: string;
    deliveryParts?: boolean;
    date?: string;
    orderIds?: string[];
    limit?: number;
    type?: number;
    startDate?: string;
    endDate?: string;
    contractor?: string;
    offset?: number;
    status?: string;
    guidList?: string[];
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Ожидался JSON" }, { status: 400 });
  }

  const store = await readStore();
  const found =
    store.suppliers.find((item) => item.id === body.supplierId) ||
    store.suppliers.find((item) => isRosskoSupplier(item));
  if (!found || !isRosskoSupplier(found)) {
    return Response.json(
      { error: "Поставщик Росско не найден. Добавьте пресет Росско и укажите KEY1/KEY2." },
      { status: 404 },
    );
  }
  const supplier: Supplier = found;
  const orgs = store.organizations ?? [];
  if (!supplierVisibleTo(supplier, user) && user.role !== "admin") {
    return Response.json({ error: "Недостаточно прав" }, { status: 403 });
  }

  async function persistReady(ready: Supplier) {
    if (
      canEditSupplier(supplier, user, orgs) &&
      (ready.rosskoDeliveryId !== supplier.rosskoDeliveryId ||
        ready.rosskoAddressId !== supplier.rosskoAddressId ||
        ready.apiUrl !== supplier.apiUrl)
    ) {
      await upsertSupplier(ready);
    }
  }

  try {
    if (body.action === "test" || body.action === "details") {
      if (!canEditSupplier(supplier, user, orgs)) {
        return Response.json({ error: "Ключи закреплены администратором" }, { status: 403 });
      }
      if (isRosskoDemo(supplier)) {
        return Response.json(
          {
            error: "Демо-ключи Росско не считаются успехом. Укажите боевые KEY1/KEY2.",
            code: "demo",
          },
          { status: 422 },
        );
      }
      const next = await ensureRosskoDelivery(supplier);
      await persistReady(next);
      const details = await rosskoDetails(next);
      return Response.json({
        ok: details.success,
        details,
        supplier: next,
        services: [
          "GetCheckoutDetails",
          "GetSearch",
          "GetCheckout",
          "GetOrders",
          "GetDeliveryDetails",
          "GetSettlements",
          "GetBrokenWave",
        ],
      });
    }
    if (!isDeskRole(user.role)) {
      return Response.json({ error: "Недостаточно прав" }, { status: 403 });
    }
    if (body.action === "search") {
      const ready = await ensureRosskoDelivery(supplier);
      await persistReady(ready);
      const result = await rosskoSearch(ready, body.query || "");
      return Response.json(result);
    }
    if (body.action === "checkout") {
      const order = store.orders.find((item) => item.id === body.orderId);
      if (!order) return Response.json({ error: "Заказ не найден" }, { status: 404 });
      const lines = filterRosskoLines(order, supplier.id);
      if (lines.length === 0) {
        return Response.json({ error: "В заказе нет позиций Росско" }, { status: 400 });
      }
      const ready = await ensureRosskoDelivery(supplier);
      await persistReady(ready);
      const resolved = await rosskoResolveLines(ready, lines);
      const result = await rosskoCheckout(ready, {
        deliveryId: body.deliveryId || ready.rosskoDeliveryId || "",
        addressId: body.addressId || ready.rosskoAddressId,
        paymentId: body.paymentId || 1,
        requisiteId: body.requisiteId,
        contactName: body.contactName || "Менеджер",
        contactPhone: body.contactPhone || "+7",
        comment: body.comment || order.comment,
        deliveryParts: body.deliveryParts ?? true,
        parts: orderLinesToRosskoParts(resolved),
      });
      const mergedLines = order.lines.map(
        (line) => resolved.find((item) => item.id === line.id) ?? line,
      );
      const { stampLineStatuses } = await import("@/lib/order-status");
      const lineIds = resolved.map((line) => line.id);
      const stamped = result.success
        ? stampLineStatuses(mergedLines, lineIds, "supplier-commit", {
            userId: user.id,
            note: `rossko:${result.orderIds.join(",")}`,
          })
        : mergedLines;
      const updated: Order = {
        ...order,
        lines: stamped,
        status: result.success ? "supplier-commit" : order.status,
        externalIds: result.orderIds,
        externalStatus: result.success ? "supplier-commit" : "ошибка Росско",
        externalMessage: result.message || result.errors.map((item) => item.message).join("; "),
        updatedAt: new Date().toISOString(),
      };
      await upsertOrder(updated, user);
      return Response.json({ result, order: updated });
    }
    if (body.action === "orders") {
      const ids =
        body.orderIds?.length ? body.orderIds : store.orders.flatMap((item) => item.externalIds ?? []);
      const result = await rosskoOrders(supplier, ids, {
        limit: body.limit,
        type: body.type,
        startDate: body.startDate,
        endDate: body.endDate,
      });
      return Response.json(result);
    }
    if (body.action === "delivery-details") {
      const ready = await ensureRosskoDelivery(supplier);
      await persistReady(ready);
      const date = body.date || new Date().toISOString().slice(0, 10);
      const result = await rosskoDeliveryDetails(ready, date, body.addressId);
      return Response.json(result);
    }
    if (body.action === "settlements") {
      const result = await rosskoSettlements(supplier, {
        contractor: body.contractor,
        offset: body.offset,
        startDate: body.startDate,
        endDate: body.endDate,
        status: body.status,
      });
      return Response.json(result);
    }
    if (body.action === "broken-wave") {
      const result = await rosskoBrokenWave(supplier, body.guidList ?? []);
      return Response.json(result);
    }
    return Response.json(
      {
        error: "Неизвестное действие",
        allowed: [
          "test",
          "details",
          "search",
          "checkout",
          "orders",
          "delivery-details",
          "settlements",
          "broken-wave",
        ],
      },
      { status: 400 },
    );
  } catch (error) {
    const classified = classifyFetchError(error);
    const status =
      classified.code === "auth"
        ? 401
        : classified.code === "timeout"
          ? 504
          : classified.code === "offline"
            ? 503
            : classified.code === "demo"
              ? 422
              : 502;
    return Response.json(
      { error: classified.message, code: classified.code, status: classified.status },
      { status },
    );
  }
}
