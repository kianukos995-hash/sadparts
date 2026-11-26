import { NextRequest } from "next/server";
import { markOrderReadyForPickup } from "@/lib/order-notify";
import { fail, requireUser } from "@/lib/session";
import { isDeskRole } from "@/lib/scope";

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
    const order = await markOrderReadyForPickup(id, user);
    return Response.json({ ok: true, order });
  } catch (error) {
    return fail(error);
  }
}
