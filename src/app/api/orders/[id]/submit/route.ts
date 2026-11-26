import { NextRequest } from "next/server";
import { submitOrderForProcessing } from "@/lib/order-notify";
import { fail, requireUser } from "@/lib/session";
import { clientNavOnly } from "@/lib/scope";
import { readStore } from "@/lib/server-store";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser(request);
    const { id } = await context.params;
    const store = await readStore();
    const order = store.orders.find((item) => item.id === id);
    if (!order) return Response.json({ error: "Заказ не найден" }, { status: 404 });

    if (clientNavOnly(user.role)) {
      const clientId = user.clientId || "";
      if (order.clientId !== clientId) {
        return Response.json({ error: "Чужой заказ" }, { status: 403 });
      }
    }

    const result = await submitOrderForProcessing(id, user);
    return Response.json({
      ok: true,
      order: result.order,
      notify: result.notify,
    });
  } catch (error) {
    return fail(error);
  }
}
