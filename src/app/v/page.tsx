"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SiteConfig } from "@/lib/types";

type PublicSite = Pick<
  SiteConfig,
  | "brandName"
  | "tagline"
  | "phone"
  | "email"
  | "address"
  | "heroTitle"
  | "heroText"
  | "accent"
  | "showQuote"
  | "showCart"
  | "showOrders"
  | "showGarage"
>;

export default function StorefrontPreviewPage() {
  const [site, setSite] = useState<PublicSite | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    void fetch("/api/site/public")
      .then(async (response) => {
        const data = (await response.json()) as { enabled?: boolean; site?: PublicSite | null };
        setEnabled(Boolean(data.enabled));
        setSite(data.site ?? null);
      })
      .catch(() => {
        setEnabled(false);
        setSite(null);
      });
  }, []);

  if (enabled === null) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-muted-foreground">
        Загрузка витрины…
      </div>
    );
  }

  if (!enabled || !site) {
    return (
      <div className="mx-auto flex max-w-lg flex-col gap-3 px-4 py-16 text-center">
        <h1 className="text-xl font-semibold">Витрина выключена</h1>
        <p className="text-sm text-muted-foreground">
          Включите тестовый конструктор в админке: меню «Витрина».
        </p>
        <Link href="/site" className={cn(buttonVariants({ variant: "outline" }), "mx-auto w-fit")}>
          К конструктору
        </Link>
      </div>
    );
  }

  const accent = site.accent || "#b45309";

  return (
    <div className="min-h-screen bg-background">
      <header
        className="border-b px-4 py-4"
        style={{ borderColor: `${accent}33`, background: `${accent}10` }}
      >
        <div className="mx-auto flex max-w-5xl flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide" style={{ color: accent }}>
              {site.tagline || "Витрина"}
            </p>
            <h1 className="text-2xl font-bold tracking-tight">{site.brandName}</h1>
          </div>
          <p className="text-xs text-muted-foreground">
            {[site.phone, site.email].filter(Boolean).join(" · ")}
          </p>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-10">
        <section className="grid gap-3">
          <h2 className="text-3xl font-extrabold tracking-tight">{site.heroTitle}</h2>
          <p className="max-w-2xl text-muted-foreground">{site.heroText}</p>
          {site.address ? <p className="text-sm text-muted-foreground">{site.address}</p> : null}
        </section>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {site.showQuote ? (
            <Link
              href="/quote"
              className="rounded-xl border p-4 transition hover:bg-muted/40"
              style={{ borderColor: `${accent}55` }}
            >
              <p className="font-semibold">Проценка</p>
              <p className="text-xs text-muted-foreground">Артикул / OEM → цены</p>
            </Link>
          ) : null}
          {site.showCart ? (
            <Link href="/cart" className="rounded-xl border p-4 transition hover:bg-muted/40">
              <p className="font-semibold">Корзина</p>
              <p className="text-xs text-muted-foreground">Сбор заказа</p>
            </Link>
          ) : null}
          {site.showOrders ? (
            <Link href="/orders" className="rounded-xl border p-4 transition hover:bg-muted/40">
              <p className="font-semibold">Заказы</p>
              <p className="text-xs text-muted-foreground">Статусы и выдача</p>
            </Link>
          ) : null}
          {site.showGarage ? (
            <Link href="/garage" className="rounded-xl border p-4 transition hover:bg-muted/40">
              <p className="font-semibold">Гараж</p>
              <p className="text-xs text-muted-foreground">VIN и авто</p>
            </Link>
          ) : null}
        </section>

        <p className="text-xs text-muted-foreground">
          Тестовый костяк SadParts · вход в полный кабинет через{" "}
          <Link href="/login" className="underline">
            логин
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
