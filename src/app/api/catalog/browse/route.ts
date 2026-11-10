import { NextRequest } from "next/server";
import { queryPriceOffers, priceMeta } from "@/lib/catalog-query";
import { readSettings, readStore } from "@/lib/server-store";
import type { CatalogBrowseFilter } from "@/lib/file-catalog";
import { fail, requireUser } from "@/lib/session";
import { publicOffer, viewerPriceContext } from "@/lib/viewer-price";
import { canUseLiveCatalogSearch, clientNavOnly } from "@/lib/scope";
import { catalogSupplierIds, filterOffersForActor } from "@/lib/suppliers-scope";
import { anonymizeOffer, hideSuppliersFor } from "@/lib/client-catalog";

export const runtime = "nodejs";

function num(value: string | null) {
  if (!value) return undefined;
  const parsed = Number.parseFloat(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : undefined;
}

export async function GET(request: NextRequest) {
  let user;
  try {
    user = await requireUser(request);
  } catch (error) {
    return fail(error);
  }
  const url = request.nextUrl;
  const meta = url.searchParams.get("meta");
  const store = await readStore();
  const allowedIds = catalogSupplierIds(store.suppliers, user);
  const scopedSuppliers = store.suppliers.filter((item) => allowedIds.has(item.id));
  const scopedOffers = filterOffersForActor(store.offers, store.suppliers, user);
  if (meta === "1") {
    return Response.json(await priceMeta(scopedSuppliers));
  }
  const settings = await readSettings();
  const qRaw = url.searchParams.get("q") ?? "";
  const liveParam = url.searchParams.get("live");
  // Desk roles (admin/org/manager): live APIs on by default when searching; ?live=0 = file-only.
  // Results already scoped via catalogSupplierIds / scopedSuppliers.
  const live =
    canUseLiveCatalogSearch(user.role) &&
    liveParam !== "0" &&
    (liveParam === "1" || qRaw.trim().length >= 2);
  const requestedSupplierIds = hideSuppliersFor(user.role)
    ? []
    : [
        ...url.searchParams.getAll("supplierIds"),
        ...(url.searchParams.get("supplierIds") || "").split(","),
        ...url.searchParams.getAll("supplierId"),
      ]
        .map((id) => id.trim())
        .filter(Boolean)
        .filter((id, index, arr) => arr.indexOf(id) === index);
  const supplierIds = requestedSupplierIds.filter((id) => allowedIds.has(id));
  if (requestedSupplierIds.length > 0 && supplierIds.length === 0) {
    return Response.json({ offers: [], total: 0, page: 0, pageSize: 40 });
  }
  const q = qRaw;
  const category = url.searchParams.get("category") || undefined;
  const brand = url.searchParams.get("brand") || undefined;
  if (clientNavOnly(user.role) && !q.trim() && !category) {
    return Response.json({ offers: [], total: 0, page: 0, pageSize: 40, brands: [] });
  }
  const result = await queryPriceOffers(scopedSuppliers, scopedOffers, {
    q,
    qField: (["sku", "oem", "name", "brand"].includes(url.searchParams.get("field") ?? "")
      ? (url.searchParams.get("field") as CatalogBrowseFilter["qField"])
      : "any"),
    supplierIds: supplierIds.length ? supplierIds : undefined,
    brand,
    category,
    minPrice: num(url.searchParams.get("minPrice")),
    maxPrice: num(url.searchParams.get("maxPrice")),
    minDays: num(url.searchParams.get("minDays")),
    maxDays: num(url.searchParams.get("maxDays")),
    inStock: url.searchParams.get("inStock") === "1",
    changedOnly: url.searchParams.get("changed") === "1" && !clientNavOnly(user.role),
    live,
    page: Number.parseInt(url.searchParams.get("page") ?? "0", 10) || 0,
    pageSize: Number.parseInt(url.searchParams.get("pageSize") ?? "40", 10) || 40,
  });
  const selectedClientId = url.searchParams.get("clientId") || user.clientId;
  const selected = store.clients.find((item) => item.id === selectedClientId);
  const ctx = viewerPriceContext(user, store, settings);
  const offers = result.offers
    .map((offer) => publicOffer(offer, ctx, selected))
    .map((offer) => (hideSuppliersFor(user.role) ? anonymizeOffer(offer) : offer));
  if (q.trim()) {
    const { logActivity } = await import("@/lib/activity");
    void logActivity({
      userId: user.id,
      email: user.email,
      role: user.role,
      clientId: user.clientId,
      organizationId: user.organizationId,
      issuedByUserId: user.issuedByUserId,
      action: "search",
      detail: `Поиск «${q.trim()}», найдено ${result.total}`,
      path: "/quote",
      sku: q.trim(),
    });
  }
  return Response.json({ ...result, offers });
}
