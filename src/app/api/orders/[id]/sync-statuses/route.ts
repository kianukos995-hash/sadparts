import { NextRequest } from "next/server";
import { fail, requireUser } from "@/lib/session";
import { isDeskRole } from "@/lib/scope";
import { readStore, upsertOrder } from "@/lib/server-store";
import { syncOrderSupplierStatuses } from "@/lib/supplier-order-sync";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser(request);
    if (!isDeskRole(user.role)) {
      return Response.json({ error: "Недостаточно прав" }, { status: 403 });
    }
    const { id } = await context.params;
    const store = await readStore();
    const order = store.orders.find((item) => item.id === id);
    if (!order) return Response.json({ error: "Заказ не найден" }, { status: 404 });

    const result = await syncOrderSupplierStatuses(order, store.suppliers, user);
    if (result.updated > 0) {
      await upsertOrder(result.order, user);
    }
    return Response.json({
      ok: true,
      updated: result.updated,
      details: result.details,
      order: result.updated > 0 ? result.order : order,
    });
  } catch (error) {
    return fail(error);
  }
}
