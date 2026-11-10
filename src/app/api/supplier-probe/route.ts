import { NextRequest } from "next/server";
import { fail, requireUser } from "@/lib/session";
import { readStore, upsertSupplier } from "@/lib/server-store";
import { canEditSupplier, supplierVisibleTo } from "@/lib/suppliers-scope";
import { ensureAutoeuroDelivery, ensureAutoeuroPayer, isAutoeuroSupplier } from "@/lib/autoeuro";
import { probeSupplier } from "@/lib/supplier-probe";
import { ensureRosskoDelivery, isRosskoSupplier } from "@/lib/rossko";

/**
 * Live probe: network + auth + parse against the real supplier host.
 * Demo keys / mock-suppliers never count as success.
 */
export async function POST(request: NextRequest) {
  let user;
  try {
    user = await requireUser(request);
  } catch (error) {
    return fail(error);
  }

  let body: { supplierId?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Ожидался JSON" }, { status: 400 });
  }
  if (!body.supplierId) {
    return Response.json({ error: "Укажите supplierId" }, { status: 400 });
  }

  const store = await readStore();
  const supplier = store.suppliers.find((item) => item.id === body.supplierId);
  if (!supplier) {
    return Response.json({ error: "Поставщик не найден" }, { status: 404 });
  }
  const orgs = store.organizations ?? [];
  if (!supplierVisibleTo(supplier, user) && user.role !== "admin") {
    return Response.json({ error: "Недостаточно прав" }, { status: 403 });
  }
  if (!canEditSupplier(supplier, user, orgs)) {
    return Response.json({ error: "Ключи закреплены администратором" }, { status: 403 });
  }

  const result = await probeSupplier(supplier, request.nextUrl);
  if (result.ok && isRosskoSupplier(supplier)) {
    try {
      const ready = await ensureRosskoDelivery(supplier);
      if (
        ready.rosskoDeliveryId !== supplier.rosskoDeliveryId ||
        ready.rosskoAddressId !== supplier.rosskoAddressId ||
        ready.apiUrl !== supplier.apiUrl
      ) {
        await upsertSupplier(ready);
      }
    } catch {
      // probe already succeeded; persist is best-effort
    }
  }
  if (result.ok && isAutoeuroSupplier(supplier)) {
    try {
      let ready = await ensureAutoeuroDelivery(supplier);
      try {
        ready = await ensureAutoeuroPayer(ready);
      } catch {
        // payer optional for search
      }
      if (
        ready.deliveryKey !== supplier.deliveryKey ||
        ready.payerKey !== supplier.payerKey ||
        ready.apiUrl !== supplier.apiUrl ||
        ready.adapter !== supplier.adapter
      ) {
        await upsertSupplier(ready);
      }
    } catch {
      // probe already succeeded; persist is best-effort
    }
  }

  const http =
    result.ok
      ? 200
      : result.code === "auth"
        ? 401
        : result.code === "timeout"
          ? 504
          : result.code === "offline"
            ? 503
            : result.code === "demo" || result.code === "mock"
              ? 422
              : 502;

  return Response.json(result, { status: http });
}
