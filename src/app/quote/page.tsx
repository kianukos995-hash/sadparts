"use client";

import { Fragment, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronDown, Filter, PanelLeft, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { OfferDrawer } from "@/components/offer-drawer";
import { BrandDialog, BrandMark } from "@/components/brand-mark";
import { PriceChange } from "@/components/price-change";
import {
  AddToOrderButtons,
  openQuoteContextMenu,
  type QuoteMenuState,
} from "@/components/add-to-order";
import { QuoteContextMenu } from "@/components/quote-context-menu";
import { CopyableSku } from "@/components/copyable-sku";
import { ClientCartBar } from "@/components/client-carts";
import { SearchPick } from "@/components/search-pick";
import { SupplierFilter } from "@/components/supplier-filter";
import { RepriceQuickAccess, useRepriceCheck } from "@/components/reprice-banner";
import { SupplierLogo } from "@/components/supplier-logo";
import { SortToggle, type SortDir } from "@/components/sort-toggle";
import { useAvtoPrice } from "@/hooks/use-avtoprice";
import { useViewerPricing } from "@/hooks/use-viewer-pricing";
import { formatDays, formatMoney, formatStock } from "@/lib/format";
import { findDraftForClient } from "@/lib/order";
import { applicabilityOf, sellWarning } from "@/lib/offer-extra";
import { pairLabel } from "@/lib/pairs";
import { PriceFormula } from "@/components/price-formula";
import { clientPriceBreakdown } from "@/lib/pricing";
import { sortOffers } from "@/lib/sort-offers";
import { availableStock, formatFreeStock, reservedQty } from "@/lib/stock";
import { ownQty } from "@/lib/warehouse";
import { canCreateSupplier } from "@/lib/suppliers-scope";
import { CATEGORIES, type Offer, type Supplier } from "@/lib/types";
import { cn } from "@/lib/utils";
import { normalizeSku } from "@/lib/format";

function QuotePageInner() {
  const searchParams = useSearchParams();
  const {
    ready,
    suppliers,
    clients,
    settings,
    drafts,
    orders,
    setActiveDraftId,
    removeOrder,
    draft,
    warehouseLots,
  } = useAvtoPrice();
  const [sku, setSku] = useState(() => searchParams.get("sku") || searchParams.get("q") || "");
  const [name, setName] = useState(() => searchParams.get("name") || "");
  const [category, setCategory] = useState(() => searchParams.get("category") || "");
  /** Пустой массив = все поставщики; иначе только выбранные (мультивыбор). */
  const [supplierIds, setSupplierIds] = useState<string[]>([]);
  const [brand, setBrand] = useState("all");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minDays, setMinDays] = useState("");
  const [maxDays, setMaxDays] = useState("");
  const [inStock, setInStock] = useState(false);
  const [changedOnly, setChangedOnly] = useState(false);
  /** Desk live всегда вкл.; тоггл убран с шапки (статус API — на обзоре). */
  const live = true;
  const [clientId, setClientId] = useState(searchParams.get("clientId") ?? "");
  const [orderId, setOrderId] = useState(searchParams.get("orderId") ?? "");
  const [repriceOpen, setRepriceOpen] = useState(searchParams.get("reprice") === "1");
  const [page, setPage] = useState(0);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [total, setTotal] = useState(0);
  const [brands, setBrands] = useState<{ name: string; count: number }[]>([]);
  const [brandOptions, setBrandOptions] = useState<{ name: string; count: number }[]>([]);
  const [needsBrand, setNeedsBrand] = useState(false);
  const [brandHint, setBrandHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Offer | null>(null);
  const [brandInfo, setBrandInfo] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [suppliersOpen, setSuppliersOpen] = useState(false);
  const [deliverySort, setDeliverySort] = useState<SortDir>("asc");
  const [priceSort, setPriceSort] = useState<SortDir>("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [skuOffers, setSkuOffers] = useState<Offer[]>([]);
  const [menu, setMenu] = useState<QuoteMenuState | null>(null);
  const viewer = useViewerPricing(clientId);
  const quoteClientId = viewer.locked && viewer.clientId ? viewer.clientId : clientId;
  const repriceOrderId = orderId || draft?.id || "";
  const reprice = useRepriceCheck(repriceOrderId);
  const problemSkus = useMemo(
    () => new Set(reprice.problems.map((item) => item.line.sku.replace(/\s+/g, "").toUpperCase())),
    [reprice.problems],
  );

  const client = viewer.client ?? clients.find((item) => item.id === quoteClientId);
  const targetOrder = orders.find((item) => item.id === orderId) ?? null;
  const names = useMemo(
    () => new Map(suppliers.map((item) => [item.id, item])),
    [suppliers],
  );

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- quote opens with ?clientId=&orderId= from an order */
    const fromClient = searchParams.get("clientId") ?? "";
    const fromOrder = searchParams.get("orderId") ?? "";
    const fromSku = searchParams.get("sku") || searchParams.get("q") || "";
    const fromName = searchParams.get("name") ?? "";
    const fromCategory = searchParams.get("category") ?? "";
    if (fromClient) setClientId(fromClient);
    if (fromOrder) {
      setOrderId(fromOrder);
      setActiveDraftId(fromOrder);
    }
    if (searchParams.get("reprice") === "1") setRepriceOpen(true);
    if (fromSku) setSku(fromSku);
    if (fromName) setName(fromName);
    if (fromCategory) setCategory(fromCategory);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [searchParams, setActiveDraftId]);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- open the quick-access strip when the draft needs reprice */
    if (reprice.needsReprice) setRepriceOpen(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [reprice.needsReprice]);

  const load = useCallback(() => {
    const q = [sku, name].filter(Boolean).join(" ").trim();
    if (viewer.locked && !q && !category) {
      setOffers([]);
      setTotal(0);
      setBusy(false);
      return;
    }
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (!viewer.locked && supplierIds.length) params.set("supplierIds", supplierIds.join(","));
    if (brand !== "all") params.set("brand", brand);
    if (category) params.set("category", category);
    if (minPrice) params.set("minPrice", minPrice);
    if (maxPrice) params.set("maxPrice", maxPrice);
    if (minDays !== "") params.set("minDays", String(Math.max(0, Number.parseInt(minDays, 10) || 0)));
    if (maxDays !== "") {
      const capped = Math.min(9999, Math.max(0, Number.parseInt(maxDays, 10) || 0));
      params.set("maxDays", String(capped));
    }
    if (inStock) params.set("inStock", "1");
    if (changedOnly) params.set("changed", "1");
    if (!viewer.locked) params.set("live", live ? "1" : "0");
    if (quoteClientId) params.set("clientId", quoteClientId);
    params.set("page", String(page));
    params.set("pageSize", "40");
    setBusy(true);
    void fetch(`/api/catalog/browse?${params}`)
      .then(async (response) => {
        const data = (await response.json()) as {
          offers?: Offer[];
          total?: number;
          brands?: { name: string; count: number }[];
          brandOptions?: { name: string; count: number }[];
          needsBrand?: boolean;
          brandHint?: string;
        };
        setOffers(data.offers ?? []);
        setTotal(data.total ?? 0);
        if (data.brands?.length) setBrands(data.brands);
        setBrandOptions(data.brandOptions ?? []);
        setNeedsBrand(Boolean(data.needsBrand));
        setBrandHint(data.brandHint ?? "");
      })
      .finally(() => setBusy(false));
  }, [
    sku,
    name,
    category,
    supplierIds,
    brand,
    minPrice,
    maxPrice,
    minDays,
    maxDays,
    inStock,
    changedOnly,
    live,
    page,
    quoteClientId,
    viewer.locked,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(load, 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  const displayed = useMemo(
    () => sortOffers(offers, deliverySort, priceSort),
    [offers, deliverySort, priceSort],
  );
  const pages = Math.max(1, Math.ceil(total / 40));
  const extraFilterCount = [
    !viewer.locked && supplierIds.length > 0,
    brand !== "all",
    Boolean(category),
    minPrice,
    maxPrice,
    minDays !== "",
    maxDays !== "",
    inStock,
    changedOnly,
    priceSort,
    Boolean(name.trim()),
  ].filter(Boolean).length;
  const colCount = viewer.locked ? 8 : viewer.showCost ? 9 : 8;
  const searched = Boolean(sku.trim() || name.trim() || category);

  function sellOf(offer: Offer) {
    if (offer.sellPrice != null) return offer.sellPrice;
    if (viewer.locked) return offer.price;
    const breakdown = clientPriceBreakdown(
      offer.price,
      viewer.bands,
      settings.markupPercent,
      client,
    );
    return breakdown.sell;
  }

  function sameArticle(a: Offer, key: string) {
    const sku = normalizeSku(a.sku);
    const oem = normalizeSku(a.oem);
    if (sku === key || oem === key) return true;
    return (a.crossOems ?? []).some((item) => normalizeSku(item) === key);
  }

  function openExpand(offer: Offer) {
    const key = normalizeSku(offer.sku);
    setExpanded((current) => (current === offer.id ? null : offer.id));
    // Сразу показываем все строки с этой страницы: разные поставщики/склады.
    const local = displayed
      .filter((item) => sameArticle(item, key))
      .sort(
        (a, b) =>
          a.deliveryDays - b.deliveryDays ||
          a.price - b.price ||
          (names.get(a.supplierId)?.name || "").localeCompare(names.get(b.supplierId)?.name || "", "ru"),
      );
    setSkuOffers(local);
    const params = new URLSearchParams();
    params.set("q", offer.sku);
    params.set("pageSize", "120");
    params.set("page", "0");
    if (minDays !== "") params.set("minDays", String(Math.max(0, Number.parseInt(minDays, 10) || 0)));
    if (maxDays !== "") {
      params.set("maxDays", String(Math.min(9999, Math.max(0, Number.parseInt(maxDays, 10) || 0))));
    }
    if (!viewer.locked) params.set("live", live ? "1" : "0");
    if (!viewer.locked && supplierIds.length) params.set("supplierIds", supplierIds.join(","));
    if (quoteClientId) params.set("clientId", quoteClientId);
    void fetch(`/api/catalog/browse?${params}`)
      .then(async (response) => {
        const data = (await response.json()) as { offers?: Offer[] };
        const rows = (data.offers ?? [])
          .filter((item) => sameArticle(item, key))
          .sort(
            (a, b) =>
              a.deliveryDays - b.deliveryDays ||
              a.price - b.price ||
              (names.get(a.supplierId)?.name || "").localeCompare(
                names.get(b.supplierId)?.name || "",
                "ru",
              ),
          );
        setSkuOffers(rows.length ? rows : local);
      })
      .catch(() => setSkuOffers(local));
  }

  if (!ready) return <p className="text-sm text-muted-foreground">Готовлю проценку…</p>;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
      <div className="flex items-center justify-between border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Проценка запчастей</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {viewer.locked
              ? "Режим продажной цены. Наименования поставщиков скрыты. Ноль на складе нельзя положить в корзину."
              : "Поиск по SKU, OEM, названию и брендам. ПКМ — меню действий. Ноль на складе нельзя положить в корзину."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            ● База подключена
          </span>
        </div>
      </div>

      {targetOrder || draft ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm">
          <span>
            Текущий черновик{" "}
            <span className="font-mono font-semibold">
              {(targetOrder ?? draft)?.number}
            </span>
            {client ? ` · ${client.name}` : ""}
          </span>
          <div className="flex flex-wrap gap-2">
            {(targetOrder ?? draft) ? (
              <Link
                href={
                  (targetOrder ?? draft)!.status === "draft"
                    ? `/cart?id=${(targetOrder ?? draft)!.id}`
                    : `/orders/${(targetOrder ?? draft)!.id}`
                }
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                К корзине
              </Link>
            ) : null}
            {draft ? (
              <Button
                size="sm"
                variant="ghost"
                title="Сбросить черновик"
                onClick={() => {
                  if (!confirm(`Удалить черновик ${draft.number}?`)) return;
                  void removeOrder(draft.id).then(() => {
                    setOrderId("");
                    toast.success("Черновик удалён");
                  });
                }}
              >
                <X />
                Сбросить
              </Button>
            ) : null}
            {reprice.needsReprice ? (
              <Button size="sm" type="button" onClick={() => setRepriceOpen(true)}>
                Перепроценить
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {repriceOpen ? (
        <RepriceQuickAccess
          orderId={repriceOrderId}
          problems={reprice.problems}
          loading={reprice.loading}
          error={reprice.error}
          onPickSku={(value) => {
            setSku(value);
            setPage(0);
            setRepriceOpen(true);
          }}
          onResolveByOffer={(offer) => reprice.resolveByOffer(offer)}
          onClose={() => setRepriceOpen(false)}
        />
      ) : null}

      {/* Артикул / OEM сверху */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {!viewer.locked ? (
            <Button
              type="button"
              variant={suppliersOpen ? "secondary" : "outline"}
              size="lg"
              className="h-11 shrink-0"
              onClick={() => setSuppliersOpen((v) => !v)}
              title="Поставщики"
            >
              <PanelLeft className="size-4" />
              <span className="ml-1.5 hidden sm:inline">Поставщики</span>
              {supplierIds.length ? (
                <span className="ml-1 rounded-full bg-primary/15 px-1.5 text-[10px] font-semibold">
                  {supplierIds.length}
                </span>
              ) : null}
            </Button>
          ) : null}
          <Input
            placeholder="Артикул или OEM…"
            value={sku}
            onChange={(e) => {
              setSku(e.target.value);
              setPage(0);
            }}
            onKeyDown={(e) => e.key === "Enter" && load()}
            className="h-11 flex-1 text-base shadow-inner bg-background"
          />
          <Button size="lg" onClick={() => { setPage(0); load(); }} className="h-11 px-8 font-semibold">
            <Search className="mr-2 size-4" /> Найти
          </Button>
          <Button
            type="button"
            variant={filtersOpen ? "secondary" : "outline"}
            size="lg"
            className="h-11"
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <Filter className="mr-2 size-4" />
            Фильтры поиска
            {extraFilterCount ? (
              <span className="ml-1.5 rounded-full bg-primary/15 px-1.5 text-[10px] font-semibold">
                {extraFilterCount}
              </span>
            ) : null}
          </Button>
        </div>
      </div>

      <div className="flex gap-4">
        {suppliersOpen && !viewer.locked ? (
          <aside className="w-full shrink-0 rounded-xl border border-border bg-card p-3 sm:w-64 lg:w-72">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Поставщики</p>
              <Button type="button" size="icon-sm" variant="ghost" onClick={() => setSuppliersOpen(false)}>
                <X className="size-4" />
              </Button>
            </div>
            <SupplierFilter
              suppliers={suppliers}
              multi
              values={supplierIds}
              onValuesChange={(ids) => {
                setSupplierIds(ids);
                setPage(0);
              }}
              canCreate={canCreateSupplier(viewer.user)}
            />
          </aside>
        ) : null}

        <div className="min-w-0 flex-1 flex flex-col gap-4">

        {filtersOpen ? (
          <div className="grid gap-3 rounded-xl border border-border bg-card/60 p-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <Label className="mb-1 block text-xs font-medium text-muted-foreground">Название</Label>
              <Input
                placeholder="Поиск по названию…"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setPage(0);
                }}
                onKeyDown={(e) => e.key === "Enter" && load()}
                className="bg-background"
              />
            </div>
            <div>
              <Label className="mb-1 block text-xs font-medium text-muted-foreground">Категория</Label>
              <SearchPick
                value={category}
                onChange={(id) => {
                  setCategory(id || "");
                  setPage(0);
                }}
                placeholder="Все категории"
                emptyLabel="Все категории"
                options={CATEGORIES.map((item) => ({ id: item, label: item }))}
              />
            </div>
            <div>
              <Label className="mb-1 block text-xs font-medium text-muted-foreground">Бренд</Label>
              <SearchPick
                value={brand === "all" ? "" : brand}
                onChange={(id) => {
                  setBrand(id || "all");
                  setPage(0);
                }}
                placeholder="Найти бренд…"
                emptyLabel="Все бренды"
                options={brands.map((item) => ({
                  id: item.name,
                  label: `${item.name} · ${item.count}`,
                }))}
              />
            </div>
            <div>
              <Label className="mb-1 block text-xs font-medium text-muted-foreground">Цена, ₽</Label>
              <div className="flex items-center gap-2">
                <Input
                  placeholder="от"
                  inputMode="decimal"
                  value={minPrice}
                  onChange={(event) => {
                    setMinPrice(event.target.value);
                    setPage(0);
                  }}
                  className="bg-background"
                />
                <Input
                  placeholder="до"
                  inputMode="decimal"
                  value={maxPrice}
                  onChange={(event) => {
                    setMaxPrice(event.target.value);
                    setPage(0);
                  }}
                  className="bg-background"
                />
                <SortToggle
                  value={priceSort}
                  onChange={setPriceSort}
                  ascTitle="От меньшей"
                  descTitle="От большей"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label className="text-xs font-medium text-muted-foreground">Срок, дн. (0…9999)</Label>
              <div className="flex items-center gap-2">
                <Input
                  placeholder="от 0"
                  inputMode="numeric"
                  value={minDays}
                  onChange={(event) => {
                    setMinDays(event.target.value.replace(/[^\d]/g, ""));
                    setPage(0);
                  }}
                  className="bg-background"
                />
                <Input
                  placeholder="до 9999"
                  inputMode="numeric"
                  value={maxDays}
                  onChange={(event) => {
                    setMaxDays(event.target.value.replace(/[^\d]/g, ""));
                    setPage(0);
                  }}
                  className="bg-background"
                />
                <SortToggle
                  value={deliverySort}
                  onChange={setDeliverySort}
                  ascTitle="Сначала короче срок"
                  descTitle="Сначала дольше срок"
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={inStock}
                  onCheckedChange={(checked) => setInStock(checked === true)}
                />
                <Label className="font-normal">В наличии</Label>
              </label>
              {viewer.showAdminCost ? (
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={changedOnly}
                    onCheckedChange={(checked) => setChangedOnly(checked === true)}
                  />
                  <Label className="font-normal">Обновления цены</Label>
                </label>
              ) : null}
            </div>
          </div>
        ) : null}

      {!viewer.locked ? (
        <ClientCartBar clientId={quoteClientId} onClientId={setClientId} onSelectDraft={setOrderId} />
      ) : null}

      {needsBrand && brandOptions.length > 0 && brand === "all" ? (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
          <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
            {brandHint || "На этот артикул несколько брендов — выберите бренд для проценки."}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Число = сколько поставщиков отдали этот бренд. После выбора сразу офферы (без списка поставщиков).
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {brandOptions.slice(0, 30).map((item) => (
              <button
                key={item.name}
                type="button"
                className={cn(
                  "inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-semibold transition-all",
                  "border-transparent bg-muted text-muted-foreground hover:bg-muted/80",
                )}
                onClick={() => {
                  setBrand(item.name);
                  setSuppliersOpen(false);
                  setFiltersOpen(false);
                  setPage(0);
                }}
              >
                {item.name}
                <span className="ml-1.5 rounded-full bg-background/80 px-1.5 text-[10px] font-bold tabular-nums">
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {brand !== "all" ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>
            Бренд: <span className="font-semibold text-foreground">{brand}</span>
          </span>
          <button
            type="button"
            className="underline-offset-2 hover:underline"
            onClick={() => {
              setBrand("all");
              setPage(0);
            }}
          >
            Сбросить
          </button>
        </div>
      ) : null}

      <p className="text-xs text-muted-foreground">
        {viewer.locked && !searched
          ? "Введите артикул, название или выберите категорию — полный список скрыт."
          : busy
            ? "Ищу…"
            : needsBrand && brand === "all"
              ? `Выберите бренд · ${brandOptions.length} вариантов`
              : `${total.toLocaleString("ru-RU")} позиций`}
        {searched || !viewer.locked ? ` · страница ${page + 1}/${pages}` : ""}
      </p>

      {displayed.length === 0 && !busy ? (
        <p className="rounded-xl border border-dashed px-4 py-12 text-center text-sm text-muted-foreground">
          {viewer.locked && !searched
            ? "Полный каталог закрыт. Найдите запчасть по артикулу, OEM, названию или категории с главной."
            : needsBrand && brand === "all"
              ? "Слишком много брендов на артикул. Выберите бренд выше (например ZIC)."
            : viewer.locked
              ? "По этому запросу позиций нет. Попробуйте другой артикул или категорию."
              : "Позиций нет. Добавьте Авто-Евро/Росско с ключом, нажмите «Проверить», затем ищите артикул (кроссы подтянутся сами)."}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Артикул</TableHead>
              <TableHead>Бренд</TableHead>
              <TableHead>Наименование</TableHead>
              <TableHead>{viewer.locked ? "Склад" : "Поставщик"}</TableHead>
              {viewer.showCost ? (
                <TableHead className="text-right">{viewer.costLabel}</TableHead>
              ) : null}
              <TableHead className="text-right">Цена</TableHead>
              <TableHead className="text-right">Срок</TableHead>
              <TableHead className="text-right">{viewer.locked ? "Наличие" : "Ост. у пост."}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {displayed.map((offer) => {
              const breakdown = clientPriceBreakdown(
                offer.price,
                viewer.bands,
                settings.markupPercent,
                client,
              );
              const sell = sellOf(offer);
              const warn = viewer.showCost
                ? sellWarning(offer.price, viewer.bands, settings.markupPercent, client)
                : "";
              const cars = applicabilityOf(offer);
              const open = expanded === offer.id;
              return (
                <Fragment key={offer.id}>
                  <TableRow
                    key={offer.id}
                    className={cn(
                      "cursor-pointer",
                      problemSkus.has(offer.sku.replace(/\s+/g, "").toUpperCase()) && "bg-amber-50",
                    )}
                    onClick={() => {
                      if (viewer.locked) {
                        openExpand(offer);
                        return;
                      }
                      setSelected(offer);
                      void fetch("/api/activity/track", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          action: "view_offer",
                          detail: `Проценка ${offer.sku} ${offer.brand}`,
                          path: "/quote",
                          sku: offer.sku,
                          brand: offer.brand,
                          offerId: offer.id,
                          sellPrice: sell,
                          stock: offer.stock,
                          deliveryDays: offer.deliveryDays,
                        }),
                      });
                    }}
                    onContextMenu={(event) => openQuoteContextMenu(event, offer, setMenu)}
                  >
                    <TableCell
                      className={cn(
                        problemSkus.has(offer.sku.replace(/\s+/g, "").toUpperCase()) && "font-semibold text-amber-900",
                      )}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <CopyableSku sku={offer.sku} />
                      {offer.pairSide ? (
                        <p className="text-[10px] text-muted-foreground">{pairLabel(offer.pairSide)}</p>
                      ) : null}
                    </TableCell>
                    <TableCell onClick={(event) => event.stopPropagation()}>
                      <BrandMark brand={offer.brand} onOpen={(item) => setBrandInfo(item.name)} />
                    </TableCell>
                    <TableCell>
                      <p>{offer.name}</p>
                      {cars ? <p className="text-[11px] text-muted-foreground">{cars}</p> : null}
                      {viewer.showCost ? <PriceChange offer={offer} /> : null}
                    </TableCell>
                    <TableCell className="text-xs">
                      <QuoteSupplierCell
                        supplier={names.get(offer.supplierId)}
                        warehouse={offer.warehouse}
                        hideName={viewer.locked}
                      />
                    </TableCell>
                    {viewer.showCost ? (
                      <TableCell className="text-right">
                        {formatMoney(offer.costPrice ?? offer.price, offer.currency)}
                      </TableCell>
                    ) : null}
                    <TableCell className={cn("text-right", warn && "text-amber-800")}>
                      <div className="flex items-center justify-end gap-1">
                        <span className="font-medium">{formatMoney(sell, offer.currency)}</span>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          type="button"
                          title={viewer.locked ? "Склады и сроки" : "Склады и поставщики"}
                          onClick={(event) => {
                            event.stopPropagation();
                            openExpand(offer);
                          }}
                        >
                          <ChevronDown className={cn("size-4 transition", open && "rotate-180")} />
                        </Button>
                      </div>
                      {viewer.view !== "clean" && !viewer.locked ? (
                        <PriceFormula
                          breakdown={breakdown}
                          currency={offer.currency}
                          compact
                          view={viewer.view}
                        />
                      ) : null}
                      {warn && viewer.showCost ? (
                        <p className="text-[10px] font-normal">ниже закупа</p>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      {formatDays(offer.deliveryDays)}
                    </TableCell>
                    <TableCell className="text-right">
                      <p>{formatFreeStock(availableStock(offer, orders), reservedQty(orders, offer.id))}</p>
                      {viewer.locked ? (
                        <p className="text-[10px] text-muted-foreground">на складе</p>
                      ) : (
                        <>
                      <p className="text-[10px] text-muted-foreground">у поставщика</p>
                      <p className="text-[10px] text-muted-foreground">
                          свой склад {ownQty(warehouseLots, offer.sku, offer.brand, viewer.user?.organizationId)} шт.
                        </p>
                        </>
                      )}
                    </TableCell>
                    <TableCell onClick={(event) => event.stopPropagation()}>
                      <AddToOrderButtons
                        offer={offer}
                        compact
                        clientId={quoteClientId}
                        orderId={orderId || undefined}
                        onAdded={(added) => reprice.resolveByOffer(added)}
                      />
                    </TableCell>
                  </TableRow>
                  {open ? (
                    <TableRow key={`${offer.id}-warehouses`}>
                      <TableCell colSpan={colCount} className="bg-muted/30">
                        <p className="mb-2 text-xs font-medium">
                          Сравнение по артикулу {offer.sku}: кто есть · цена · срок · шт.
                        </p>
                        <div className="grid gap-2">
                          {(skuOffers.length ? skuOffers : [offer]).map((row) => (
                            <div
                              key={row.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <SupplierLogo
                                  supplier={names.get(row.supplierId)}
                                  size="sm"
                                  className="size-8 shrink-0 rounded-md"
                                />
                                <div>
                                  <p className="text-sm font-medium">
                                    {viewer.locked
                                      ? row.warehouse || "склад"
                                      : `${names.get(row.supplierId)?.name || "Поставщик"} · ${row.warehouse || "склад"}`}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {row.brand} · {row.sku}
                                    {row.notes ? ` · ${row.notes}` : ""}
                                  </p>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-4">
                                <div className="text-right">
                                  <p className="text-sm font-semibold">
                                    {formatMoney(sellOf(row), row.currency)}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {formatDays(row.deliveryDays)} · {formatStock(row.stock)}
                                  </p>
                                </div>
                                <AddToOrderButtons
                                  offer={row}
                                  compact
                                  clientId={quoteClientId}
                                  orderId={orderId || undefined}
                                  onAdded={(added) => reprice.resolveByOffer(added)}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      )}

      {pages > 1 ? (
        <div className="flex items-center justify-between">
          <Button variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            Назад
          </Button>
          <span className="text-sm text-muted-foreground">
            {page + 1} / {pages}
          </span>
          <Button
            variant="outline"
            disabled={page + 1 >= pages}
            onClick={() => setPage((p) => p + 1)}
          >
            Далее
          </Button>
        </div>
      ) : null}

        </div>
      </div>

      {!viewer.locked ? (
        <OfferDrawer
          offer={selected}
          offers={displayed}
          suppliers={suppliers}
          clients={clients}
          clientId={quoteClientId}
          orderId={orderId || undefined}
          markupPercent={settings.markupPercent}
          priceBands={viewer.bands}
          onOpenChange={(openState) => !openState && setSelected(null)}
        />
      ) : selected ? (
        <OfferDrawer
          offer={selected}
          offers={skuOffers.length ? skuOffers : displayed}
          suppliers={suppliers}
          clients={clients}
          clientId={quoteClientId}
          orderId={orderId || undefined}
          markupPercent={settings.markupPercent}
          priceBands={viewer.bands}
          compact
          onOpenChange={(openState) => !openState && setSelected(null)}
        />
      ) : null}
      <BrandDialog brand={brandInfo} onOpenChange={(open) => !open && setBrandInfo(null)} />
      <QuoteContextMenu
        menu={menu}
        clientId={quoteClientId}
        orderId={orderId || undefined}
        onClose={() => setMenu(null)}
        onDetails={(offer) => {
          if (viewer.locked) openExpand(offer);
          else setSelected(offer);
        }}
      />
    </div>
  );
}

function QuoteSupplierCell({
  supplier,
  warehouse,
  hideName,
}: {
  supplier?: Supplier;
  warehouse?: string;
  hideName: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <SupplierLogo supplier={supplier} size="sm" className="size-8 shrink-0 rounded-md" />
      <div className="min-w-0">
        {hideName ? null : <p className="truncate font-medium">{supplier?.name || "Поставщик"}</p>}
        <p className="truncate text-[11px] text-muted-foreground">{warehouse || "склад не указан"}</p>
      </div>
    </div>
  );
}

export default function QuotePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Загрузка проценки…</p>}>
      <QuotePageInner />
    </Suspense>
  );
}
