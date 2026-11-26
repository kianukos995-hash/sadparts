import { NextRequest } from "next/server";
import {
  autoeuroCreateOrder,
  autoeuroGetBalance,
  autoeuroGetDeliveries,
  autoeuroGetOrders,
  autoeuroGetPayers,
  autoeuroGetStatuses,
  autoeuroGetWarehouses,
  autoeuroProbe,
  autoeuroSearch,
  ensureAutoeuroDelivery,
  ensureAutoeuroPayer,
  isAutoeuroSupplier,
} from "@/lib/autoeuro";
import { fail, requireUser } from "@/lib/session";
import { stampLineStatuses } from "@/lib/order-status";
import { readStore, upsertOrder, upsertSupplier } from "@/lib/server-store";
import { canEditSupplier, supplierVisibleTo } from "@/lib/suppliers-scope";
import { classifyFetchError } from "@/lib/supplier-debug-log";
import { isDeskRole } from "@/lib/scope";
import type { Order, PublicUser, Supplier } from "@/lib/types";

/**
 * АвтоЕвро JSON API v2 — https://api.autoeuro.ru/api/v2/json
 * Auth: header `key` = API-ключ из ЛК.
 * actions: test|balance|deliveries|payers|warehouses|statuses|search|create_order|orders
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
    orderId?: string;
    query?: string;
    deliveryKey?: string;
    payerKey?: string;
    items?: Array<{ offer_key: string; quantity: number; price?: number; comment?: string }>;
    waitAllGoods?: boolean;
    comment?: string;
    deliveryDate?: string;
    orders?: Array<string | number>;
    from?: string;
    to?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Ожидался JSON" }, { status: 400 });
  }

  const store = await readStore();
  const found =
    store.suppliers.find((item) => item.id === body.supplierId) ||
    store.suppliers.find((item) => isAutoeuroSupplier(item));
  if (!found || !isAutoeuroSupplier(found)) {
    return Response.json(
      { error: "Поставщик АвтоЕвро не найден. Добавьте пресет Авто-Евро и API-ключ." },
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
      (ready.deliveryKey !== supplier.deliveryKey ||
        ready.payerKey !== supplier.payerKey ||
        ready.apiUrl !== supplier.apiUrl ||
        ready.adapter !== supplier.adapter)
    ) {
      await upsertSupplier(ready);
    }
  }

  try {
    if (body.action === "test" || body.action === "probe") {
      if (!canEditSupplier(supplier, user, orgs)) {
        return Response.json({ error: "Ключи закреплены администратором" }, { status: 403 });
      }
      const result = await autoeuroProbe(supplier);
      await persistReady(result.supplier);
      return Response.json({
        ok: true,
        message: result.message,
        balance: result.balance,
        deliveries: result.deliveries,
        supplier: result.supplier,
        services: [
          "get_balance",
          "get_deliveries",
          "get_warehouses",
          "get_payers",
          "search_brands",
          "search_items",
          "create_order",
          "get_orders",
          "get_statuses",
        ],
      });
    }
    if (!isDeskRole(user.role)) {
      return Response.json({ error: "Недостаточно прав" }, { status: 403 });
    }
    if (body.action === "balance") {
      return Response.json({ balance: await autoeuroGetBalance(supplier) });
    }
    if (body.action === "deliveries") {
      const ready = await ensureAutoeuroDelivery(supplier);
      await persistReady(ready);
      return Response.json({ deliveries: await autoeuroGetDeliveries(ready), supplier: ready });
    }
    if (body.action === "payers") {
      const ready = await ensureAutoeuroPayer(supplier);
      await persistReady(ready);
      return Response.json({ payers: await autoeuroGetPayers(ready), supplier: ready });
    }
    if (body.action === "warehouses") {
      const ready = await ensureAutoeuroDelivery(supplier);
      await persistReady(ready);
      return Response.json({
        warehouses: await autoeuroGetWarehouses(ready, body.deliveryKey || ready.deliveryKey),
      });
    }
    if (body.action === "statuses") {
      const { mapSupplierStatus, effectiveStatusMap } = await import("@/lib/supplier-status-map");
      const raw = await autoeuroGetStatuses(supplier);
      const statuses = raw.map((row) => {
        const code = String(row.status_id ?? row.id ?? row.code ?? row.status ?? "");
        const name = String(row.name ?? row.status_name ?? row.title ?? code);
        return {
          ...row,
          code,
          name,
          mapped: mapSupplierStatus(supplier, code || name),
        };
      });
      return Response.json({ statuses, statusMap: effectiveStatusMap(supplier) });
    }
    if (body.action === "search") {
      const ready = await ensureAutoeuroDelivery(supplier);
      await persistReady(ready);
      return Response.json(await autoeuroSearch(ready, body.query || ""));
    }
    if (body.action === "create_order") {
      const ready = await ensureAutoeuroPayer(supplier);
      await persistReady(ready);
      let items = body.items ?? [];
      let order: Order | undefined;
      let lineIds: string[] = [];
      if (body.orderId) {
        order = store.orders.find((item) => item.id === body.orderId);
        if (!order) return Response.json({ error: "Заказ не найден" }, { status: 404 });
        const aeLines = order.lines.filter(
          (line) =>
            line.supplierId === ready.id &&
            (line.fulfillFrom ?? "supplier") === "supplier" &&
            (line.stockId || line.guid),
        );
        if (!aeLines.length) {
          return Response.json(
            { error: "Нет позиций АвтоЕвро с offer_key (stockId)" },
            { status: 400 },
          );
        }
        lineIds = aeLines.map((line) => line.id);
        items = aeLines.map((line) => ({
          offer_key: String(line.stockId || line.guid),
          quantity: line.qty,
          price: line.buyPrice,
        }));
      }
      const result = await autoeuroCreateOrder(ready, {
        deliveryKey: body.deliveryKey || ready.deliveryKey || "",
        payerKey: body.payerKey || ready.payerKey || "",
        items,
        waitAllGoods: body.waitAllGoods,
        comment: body.comment ?? order?.comment,
        deliveryDate: body.deliveryDate,
      });
      if (order && result.result) {
        const stamped = stampLineStatuses(order.lines, lineIds, "supplier-commit", {
          userId: user.id,
          note: `autoeuro:${result.orderId ?? "ok"}`,
        });
        const externalId = result.orderId != null ? String(result.orderId) : "";
        const updated: Order = {
          ...order,
          lines: stamped,
          status: order.status === "draft" ? "v-zakaze" : "supplier-commit",
          externalIds: externalId
            ? [...new Set([...(order.externalIds ?? []), externalId])]
            : order.externalIds,
          externalStatus: "supplier-commit",
          externalMessage: result.description || "АвтоЕвро create_order OK",
          updatedAt: new Date().toISOString(),
        };
        await upsertOrder(updated, user);
        return Response.json({ result, supplier: ready, order: updated });
      }
      return Response.json({ result, supplier: ready });
    }
    if (body.action === "orders") {
      return Response.json({
        orders: await autoeuroGetOrders(supplier, {
          orders: body.orders,
          from: body.from,
          to: body.to,
          deliveryKey: body.deliveryKey,
          payerKey: body.payerKey,
        }),
      });
    }
    return Response.json(
      {
        error: "Неизвестное действие",
        allowed: [
          "test",
          "probe",
          "balance",
          "deliveries",
          "payers",
          "warehouses",
          "statuses",
          "search",
          "create_order",
          "orders",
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
            : 502;
    return Response.json(
      { error: classified.message, code: classified.code, status: classified.status },
      { status },
    );
  }
}
