"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Offer, OrderLine } from "@/lib/types";

const REPRICE_MONEY_EPS = 0.009;

function repriceMoneyEqual(a: number, b: number) {
  return Math.abs(a - b) <= REPRICE_MONEY_EPS;
}

function skuKey(value: string) {
  return value.replace(/\s+/g, "").toUpperCase();
}

function isRepriceProblem(item: RepriceChange) {
  if (item.problem === false) return false;
  const reasons = (item.reasons ?? []).filter((entry) => entry.length > 0);
  if (reasons.length > 0) return true;
  if (item.missing || item.skuMismatch || item.offerMismatch || item.stockShortage || item.daysChanged) {
    return true;
  }
  if (item.priceChanged) {
    const was = item.line.snapshotSell ?? item.line.buyPrice;
    const now =
      item.line.snapshotSell != null
        ? (item.currentSell ?? item.line.buyPrice)
        : (item.currentBuy ?? item.line.buyPrice);
    if (!repriceMoneyEqual(was, now)) return true;
  }
  if (item.stockShortage) return true;
  if (item.stockChanged && item.line.snapshotStock != null) {
    return item.line.snapshotStock !== (item.currentStock ?? 0);
  }
  return item.problem === true;
}

function matchesLive(offer: Offer, change: RepriceChange) {
  if (skuKey(offer.sku) !== skuKey(change.line.sku)) return false;
  if (offer.stock <= 0) return false;
  if (change.missing || change.skuMismatch) return true;
  if (offer.supplierId === change.line.supplierId && (offer.warehouse || "") === (change.line.warehouse || "")) {
    return offer.stock >= change.line.qty;
  }
  return true;
}

export type RepriceChange = {
  line: OrderLine;
  missing: boolean;
  priceChanged: boolean;
  stockChanged: boolean;
  stockShortage?: boolean;
  daysChanged: boolean;
  skuMismatch?: boolean;
  offerMismatch?: boolean;
  problem?: boolean;
  reasons?: string[];
  currentBuy?: number;
  currentStock?: number;
  currentDays?: number;
  currentSell?: number;
};

type Fill = {
  sku: string;
  qty: number;
  shortage: number;
  offers: { offer: Offer; take: number; sell: number }[];
};

function fillRowKey(fill: Fill, index: number) {
  const offersKey = fill.offers
    .map((part) => `${part.offer.id}|${part.offer.brand}|${part.take}|${part.sell}`)
    .join(";");
  return `${fill.sku}::${index}::${fill.qty}::${fill.shortage}::${offersKey || "empty"}`;
}

function problemRowKey(item: RepriceChange, index: number) {
  return `${item.line.id}::${item.line.sku}::${index}`;
}

export function useRepriceCheck(orderId?: string) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<{ needsReprice: boolean; changes: RepriceChange[]; fills: Fill[] } | null>(
    null,
  );
  const [dismissed, setDismissed] = useState<string[]>([]);

  const load = useCallback(() => {
    if (!orderId) {
      setData(null);
      setError("");
      return;
    }
    setLoading(true);
    setError("");
    void fetch(`/api/orders/reprice?id=${encodeURIComponent(orderId)}`)
      .then(async (response) => {
        const json = (await response.json()) as {
          error?: string;
          needsReprice?: boolean;
          changes?: RepriceChange[];
          fills?: Fill[];
        };
        if (!response.ok) throw new Error(json.error || "Не проверить цены");
        setData({
          needsReprice: Boolean(json.needsReprice),
          changes: json.changes ?? [],
          fills: json.fills ?? [],
        });
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Не проверить цены");
        setData(null);
      })
      .finally(() => setLoading(false));
  }, [orderId]);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- reprice check loads from the server after mount / order change */
    load();
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [load]);

  const problems = useMemo(() => {
    const skip = new Set(dismissed.map((sku) => sku.toLowerCase()));
    return (data?.changes ?? []).filter((item) => {
      if (skip.has(item.line.sku.toLowerCase())) return false;
      return isRepriceProblem(item);
    });
  }, [data, dismissed]);

  function resolveByOffer(offer: Offer) {
    const hit = problems.find((item) => matchesLive(offer, item));
    if (!hit) return;
    setDismissed((current) =>
      current.includes(hit.line.sku.toLowerCase()) ? current : [...current, hit.line.sku.toLowerCase()],
    );
  }

  return { loading, error, data, problems, reload: load, resolveByOffer, needsReprice: problems.length > 0 };
}

export function RepriceBanner({
  orderId,
  clientId,
}: {
  orderId: string;
  clientId?: string;
}) {
  const { loading, error, data, problems } = useRepriceCheck(orderId);

  if (loading) {
    return <p className="text-sm text-muted-foreground">Сверяю заказ с прайсом…</p>;
  }
  if (error) {
    return <p className="text-sm text-amber-800">{error}</p>;
  }
  if (!data || problems.length === 0) return null;

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <p className="flex items-center gap-2 font-medium">
        <AlertTriangle className="size-4" />
        Цены, наличие или артикул не совпадают с прайсом. Нужна перепроценка.
      </p>
      <ul className="mt-2 grid gap-1 text-xs">
        {problems.slice(0, 8).map((item, index) => (
          <li key={problemRowKey(item, index)} className="font-mono">
            <span className="rounded bg-amber-200/80 px-1">{item.line.sku}</span>
            {" — "}
            {(item.reasons ?? []).join(", ") ||
              (item.missing
                ? "позиции нет у прошлого поставщика"
                : `цена ${formatMoney(item.line.snapshotSell ?? item.line.buyPrice)} → ${formatMoney(item.currentSell ?? 0)}, наличие ${item.line.snapshotStock ?? "—"} → ${item.currentStock ?? 0}`)}
          </li>
        ))}
      </ul>
      {data.fills.some((item) => item.offers.length > 0) ? (
        <div className="mt-2 text-xs">
          <p className="font-medium">Добор по артикулу (до 2 складов, дешевле сначала):</p>
          {data.fills.map((fill, index) => (
            <p key={fillRowKey(fill, index)}>
              {fill.sku}:{" "}
              {fill.offers.map((part) => `${part.offer.brand} ${part.take} шт. по ${formatMoney(part.sell)}`).join(" + ") ||
                "нет наличия"}
              {fill.shortage ? ` · не хватает ${fill.shortage}` : ""}
            </p>
          ))}
        </div>
      ) : null}
      <Link
        href={`/quote?orderId=${orderId}${clientId ? `&clientId=${clientId}` : ""}&reprice=1`}
        className={cn(buttonVariants({ size: "sm" }), "mt-3")}
      >
        Перепроценить
      </Link>
    </div>
  );
}

export function RepriceQuickAccess({
  orderId,
  onPickSku,
  problems,
  loading,
  error,
  onClose,
}: {
  orderId?: string;
  onPickSku: (sku: string) => void;
  onResolveByOffer?: (offer: Offer) => void;
  problems: RepriceChange[];
  loading: boolean;
  error: string;
  onClose?: () => void;
}) {
  if (!orderId) return null;

  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 backdrop-blur-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400">
            <AlertTriangle className="size-4 shrink-0 text-amber-500" />
            Быстрый доступ — позиции на перепроценку
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Кликните артикул для автопоиска. После добавления подходящей строки позиция автоматически разрешится.
          </p>
        </div>
        {onClose ? (
          <Button
            size="icon-sm"
            variant="ghost"
            type="button"
            className="shrink-0 text-muted-foreground hover:text-foreground"
            onClick={onClose}
            title="Скрыть ленту"
          >
            <X className="size-4" />
          </Button>
        ) : null}
      </div>
      {loading ? <p className="mt-3 text-xs text-muted-foreground animate-pulse">Сверяю с прайсом…</p> : null}
      {error ? <p className="mt-3 text-xs text-destructive">{error}</p> : null}
      {!loading && !error && problems.length === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">Все позиции совпадают с актуальным прайсом.</p>
      ) : null}
      {problems.length > 0 ? (
        <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1.5 scrollbar-thin">
          {problems.map((item, index) => (
            <button
              key={problemRowKey(item, index)}
              type="button"
              onClick={() => onPickSku(item.line.sku)}
              className="group min-w-44 shrink-0 rounded-lg border border-amber-500/20 bg-card p-2.5 text-left transition hover:border-amber-500/60 hover:shadow-xs focus-visible:outline-hidden"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-xs font-bold tracking-tight text-foreground group-hover:text-amber-600 dark:group-hover:text-amber-400">
                  {item.line.sku}
                </span>
                <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                  {item.line.qty} шт.
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
                {(item.reasons ?? []).join(" · ") || "не совпадает с прайсом"}
              </p>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
