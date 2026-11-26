import { NextRequest } from "next/server";
import { shipOrderToClient } from "@/lib/order-notify";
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
    const body = (await request.json().catch(() => ({}))) as {
      carrier?: string;
      tracking?: string;
      addressId?: string;
    };
    const order = await shipOrderToClient(id, user, body);
    return Response.json({ ok: true, order });
  } catch (error) {
    return fail(error);
  }
}
