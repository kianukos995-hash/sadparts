import { applyPairFields } from "@/lib/offer-extra";
import { browseCatalog, catalogMeta, type CatalogBrowseFilter } from "@/lib/file-catalog";
import { categoryMatches } from "@/lib/client-catalog";
import { abcpSearch, isAbcpSupplier } from "@/lib/abcp";
import { isMotexSupplier, motexSearch } from "@/lib/motex";
import { isStpartsSupplier, stpartsSearch } from "@/lib/stparts";
import { autoeuroSearch, isAutoeuroSupplier } from "@/lib/autoeuro";
import { bergSearch, isBergSupplier } from "@/lib/berg";
import { forumSearch, isForumAutoSupplier } from "@/lib/forum-auto";
import { ixoraSearch, isIxoraSupplier } from "@/lib/ixora";
import { isRosskoDemo, isRosskoSupplier, rosskoSearch } from "@/lib/rossko";
import { isShateSupplier, shateSearch } from "@/lib/shate-m";
import type { Offer, Supplier } from "@/lib/types";

export interface QueryFilters extends CatalogBrowseFilter {
  /** Один поставщик (legacy). */
  supplierId?: string;
  /** Несколько поставщиков; пусто/undefined = все. Имеет приоритет над supplierId. */
  supplierIds?: string[];
  live?: boolean;
  page?: number;
  pageSize?: number;
}

function selectedSupplierIds(filters: QueryFilters): Set<string> | null {
  const multi = (filters.supplierIds ?? []).map((id) => id.trim()).filter(Boolean);
  if (multi.length) return new Set(multi);
  if (filters.supplierId?.trim()) return new Set([filters.supplierId.trim()]);
  return null;
}

const LIVE_OFFER_CAP = 400;

function sortOffersByPrice(a: Offer, b: Offer) {
  return a.price - b.price || a.deliveryDays - b.deliveryDays || a.sku.localeCompare(b.sku, "ru");
}

function passesOfferFilters(offer: Offer, filters: QueryFilters) {
  if (filters.brand && offer.brand.toLowerCase() !== filters.brand.toLowerCase()) return false;
  if (!categoryMatches(offer.category, filters.category)) return false;
  if (filters.inStock && offer.stock <= 0) return false;
  if (filters.minPrice && offer.price < filters.minPrice) return false;
  if (filters.maxPrice && offer.price > filters.maxPrice) return false;
  const days = Number.isFinite(offer.deliveryDays) ? offer.deliveryDays : 99;
  if (filters.minDays != null && Number.isFinite(filters.minDays) && days < filters.minDays) return false;
  if (filters.maxDays != null && Number.isFinite(filters.maxDays) && days > filters.maxDays) return false;
  if (filters.changedOnly && !offer.changedAt) return false;
  return true;
}

export async function queryPriceOffers(
  suppliers: Supplier[],
  demoOffers: Offer[],
  filters: QueryFilters,
) {
  const page = Math.max(filters.page ?? 0, 0);
  const pageSize = Math.min(Math.max(filters.pageSize ?? 40, 1), 120);
  const offset = page * pageSize;
  const onlyIds = selectedSupplierIds(filters);
  const selected = suppliers.filter(
    (item) => item.active !== false && (!onlyIds || onlyIds.has(item.id)),
  );
  const brandMap = new Map<string, number>();
  const q = (filters.q ?? "").trim().toLowerCase();
  const liveMode = Boolean(filters.live && q.length >= 2);

  const filter: CatalogBrowseFilter = {
    q: filters.q,
    qField: filters.qField,
    brand: filters.brand,
    category: filters.category,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    minDays: filters.minDays,
    maxDays: filters.maxDays,
    inStock: filters.inStock,
    changedOnly: filters.changedOnly,
  };

  const offers: Offer[] = [];
  let total = 0;
  let catalogRows = 0;

  if (liveMode) {
    // Live + file: collect a capped pool, then paginate the merged list.
    // (Old path paged files then always sliced live from 0 → page 2+ looked broken.)
    for (const supplier of selected) {
      const chunk = await browseCatalog(supplier, {
        ...filter,
        offset: 0,
        limit: Math.min(LIVE_OFFER_CAP, 200),
      });
      catalogRows += chunk.count;
      for (const brand of chunk.brands) {
        brandMap.set(brand.name, (brandMap.get(brand.name) ?? 0) + brand.count);
      }
      offers.push(...chunk.offers.map(applyPairFields));
    }
  } else {
    let remainingSkip = offset;
    let remainingTake = pageSize;
    for (const supplier of selected) {
      const chunk = await browseCatalog(supplier, {
        ...filter,
        offset: remainingSkip,
        limit: Math.max(remainingTake, 0),
      });
      catalogRows += chunk.count;
      total += chunk.total;
      for (const brand of chunk.brands) {
        brandMap.set(brand.name, (brandMap.get(brand.name) ?? 0) + brand.count);
      }
      if (remainingSkip >= chunk.total) {
        remainingSkip -= chunk.total;
        continue;
      }
      remainingSkip = 0;
      offers.push(...chunk.offers.map(applyPairFields));
      remainingTake -= chunk.offers.length;
    }
  }

  const demoHits = selected.length
    ? demoOffers.filter((offer) => {
        if (onlyIds && !onlyIds.has(offer.supplierId)) return false;
        if (!passesOfferFilters(offer, filters)) return false;
        if (!q) return true;
        const field = filters.qField || "any";
        const sku = offer.sku.toLowerCase();
        if (field === "sku") return sku.includes(q) || (offer.guid ?? "").toLowerCase().includes(q);
        if (field === "oem") return offer.oem.toLowerCase().includes(q);
        if (field === "name") return offer.name.toLowerCase().includes(q);
        if (field === "brand") return offer.brand.toLowerCase().includes(q);
        return (
          sku.includes(q) ||
          offer.brand.toLowerCase().includes(q) ||
          offer.name.toLowerCase().includes(q) ||
          offer.oem.toLowerCase().includes(q)
        );
      })
    : [];

  const seen = new Set(offers.map((item) => item.id));
  for (const offer of demoHits) {
    if (seen.has(offer.id)) continue;
    offers.push(applyPairFields(offer));
    seen.add(offer.id);
  }

  let liveHits = 0;
  /** brand → set of supplier ids that returned this brand option */
  const brandOptionSuppliers = new Map<string, Set<string>>();
  let needsBrand = false;
  let brandHint = "";
  if (liveMode) {
    const beforeLive = offers.length;
    const preferredBrand = filters.brand?.trim();
    for (const supplier of selected) {
      const mergeLive = async (
        run: () => Promise<{
          offers: Offer[];
          brandOptions?: { brand: string; code?: string; name?: string }[];
          needsBrand?: boolean;
          message?: string;
        }>,
      ) => {
        try {
          const live = await run();
          if (live.brandOptions?.length) {
            if (live.needsBrand) {
              needsBrand = true;
              brandHint = live.message || brandHint;
            }
            for (const hit of live.brandOptions) {
              const name = hit.brand?.trim();
              if (!name) continue;
              const set = brandOptionSuppliers.get(name) ?? new Set<string>();
              set.add(supplier.id);
              brandOptionSuppliers.set(name, set);
            }
          }
          for (const offer of live.offers) {
            if (seen.has(offer.id)) continue;
            if (!passesOfferFilters(offer, filters)) continue;
            offers.push(applyPairFields(offer));
            seen.add(offer.id);
          }
        } catch {
          // file catalog remains the source of truth
        }
      };

      if (supplier.adapter === "rossko" && isRosskoSupplier(supplier) && !isRosskoDemo(supplier)) {
        await mergeLive(() => rosskoSearch(supplier, q));
        continue;
      }
      if (supplier.adapter === "autoeuro" || isAutoeuroSupplier(supplier)) {
        if (!supplier.apiKey.trim()) continue;
        await mergeLive(() => autoeuroSearch(supplier, q, { brand: preferredBrand }));
        continue;
      }
      if (supplier.adapter === "forum" || isForumAutoSupplier(supplier)) {
        if (!supplier.apiKey.trim() || !supplier.apiKey2.trim()) continue;
        await mergeLive(() => forumSearch(supplier, q));
        continue;
      }
      if (supplier.adapter === "berg" || isBergSupplier(supplier)) {
        if (!supplier.apiKey.trim()) continue;
        await mergeLive(() => bergSearch(supplier, q));
        continue;
      }
      if (isStpartsSupplier(supplier)) {
        if (!supplier.apiKey.trim() || !supplier.apiKey2.trim()) continue;
        await mergeLive(() => stpartsSearch(supplier, q, { brand: preferredBrand }));
        continue;
      }
      if (supplier.adapter === "abcp" || isAbcpSupplier(supplier)) {
        if (!supplier.apiUrl.trim() || !supplier.apiKey.trim() || !supplier.apiKey2.trim()) continue;
        await mergeLive(() => abcpSearch(supplier, q, { brand: preferredBrand }));
        continue;
      }
      if (isMotexSupplier(supplier)) {
        await mergeLive(() => motexSearch(supplier, q));
        continue;
      }
      if (supplier.adapter === "shate" || isShateSupplier(supplier)) {
        if (!supplier.apiUrl.trim() || !supplier.apiKey.trim()) continue;
        await mergeLive(() => shateSearch(supplier, q));
        continue;
      }
      if (supplier.adapter === "ixora" || isIxoraSupplier(supplier)) {
        if (!supplier.apiKey.trim()) continue;
        await mergeLive(() => ixoraSearch(supplier, q));
      }
    }
    liveHits = Math.max(0, offers.length - beforeLive);
  }

  const brands = Array.from(brandMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ru"))
    .slice(0, 250);

  const brandOptions = Array.from(brandOptionSuppliers.entries())
    .map(([name, set]) => ({ name, count: set.size }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ru"));

  // Prefer API brand suggestions when Autoeuro asks to pick a brand.
  const brandsOut =
    brandOptions.length > 0
      ? brandOptions
      : brands;

  if (liveMode) {
    offers.sort(sortOffersByPrice);
    const capped = offers.slice(0, LIVE_OFFER_CAP);
    return {
      offers: capped.slice(offset, offset + pageSize),
      total: capped.length,
      page,
      pageSize,
      brands: brandsOut,
      brandOptions,
      needsBrand,
      brandHint,
      catalogRows,
      liveHits: Math.min(liveHits, LIVE_OFFER_CAP),
    };
  }

  return {
    offers: offers.slice(0, pageSize),
    total: total + demoHits.length,
    page,
    pageSize,
    brands: brandsOut,
    brandOptions: [],
    needsBrand: false,
    brandHint: "",
    catalogRows,
    liveHits: 0,
  };
}

export async function findPriceOffer(
  suppliers: Supplier[],
  demoOffers: Offer[],
  offerId: string,
) {
  const demo = demoOffers.find((item) => item.id === offerId);
  if (demo) return demo;
  const supplier = suppliers.find((item) => offerId.startsWith(`${item.id}:`));
  if (!supplier) return null;
  const token = offerId.slice(supplier.id.length + 1);
  const chunk = await browseCatalog(supplier, { q: token, limit: 40 });
  return chunk.offers.find((item) => item.id === offerId) ?? null;
}

export async function priceMeta(suppliers: Supplier[]) {
  const brands = new Map<string, number>();
  let rows = 0;
  const perSupplier: { id: string; name: string; count: number }[] = [];
  for (const supplier of suppliers.filter((item) => item.active !== false)) {
    const meta = await catalogMeta(supplier);
    rows += meta.count;
    perSupplier.push({
      id: supplier.id,
      name: supplier.name,
      count: meta.count || supplier.catalogCount || 0,
    });
    for (const brand of meta.brands) {
      brands.set(brand.name, (brands.get(brand.name) ?? 0) + brand.count);
    }
  }
  return {
    rows,
    suppliers: perSupplier,
    brands: Array.from(brands.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 250),
  };
}
