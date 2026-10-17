"use client";

import Link from "next/link";
import { useMemo } from "react";
import { PackageSearch, ShoppingCart, ClipboardList, Wallet, Sparkles, Database, ShieldCheck, ArrowRight } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useAvtoPrice } from "@/hooks/use-avtoprice";
import { useAuth } from "@/hooks/use-auth";
import { ClientHome } from "@/components/client-home";
import { RoleGate } from "@/components/role-gate";
import { formatMoney } from "@/lib/format";
import { clientNavOnly } from "@/lib/scope";
import { isSupplierConnected } from "@/lib/supplier-presets";
import { cn } from "@/lib/utils";

export default function HomePage() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <p className="text-sm font-medium text-muted-foreground animate-pulse">Загрузка платформы…</p>
      </div>
    );
  }
  if (user && clientNavOnly(user.role)) {
    return <ClientHome />;
  }
  return (
    <RoleGate allow={["admin", "organization", "manager"]}>
      <HomeInner />
    </RoleGate>
  );
}

function HomeInner() {
  const { ready, suppliers, offers, resetDemo } = useAvtoPrice();
  const { user } = useAuth();
  const admin = user?.role === "admin";

  const stats = useMemo(() => {
    const connected = suppliers.filter(isSupplierConnected).length;
    const offline = Math.max(0, suppliers.length - connected);
    const fileRows = suppliers.reduce((sum, item) => sum + (item.catalogCount ?? 0), 0);
    const brands = new Set(offers.map((offer) => offer.brand));
    const inStock = offers.filter((offer) => offer.stock > 0).length;
    const avg =
      offers.length === 0 ? 0 : offers.reduce((sum, offer) => sum + offer.price, 0) / offers.length;
    return { connected, offline, brands: brands.size, inStock, avg, fileRows };
  }, [offers, suppliers]);

  if (!ready) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <p className="text-sm font-medium text-muted-foreground animate-pulse">Индексация базы данных…</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8">
      {/* Hero Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-border/80 bg-gradient-to-br from-primary/10 via-card to-card p-8 shadow-xs">
        <div className="absolute -right-10 -top-10 size-64 rounded-full bg-primary/5 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary mb-3">
              <Sparkles className="size-3.5" />
              <span>Enterprise Core Active · Prisma SQLite</span>
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              Система проценки и заказов <span className="text-primary">SadParts</span>
            </h1>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              {admin
                ? "Высокопроизводительный хаб агрегации поставщиков, управления наценками и контроля складов. Всё работает в едином контуре."
                : "Рабочий стол организации: быстрая проценка, оформление заказов и управление клиентской базой."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/quote" className={cn(buttonVariants({ size: "lg" }), "shadow-md")}>
              <PackageSearch className="mr-2 size-4" />
              Проценка запчастей
            </Link>
            <Link href="/cart" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
              <ShoppingCart className="mr-2 size-4" />
              Корзина
            </Link>
          </div>
        </div>
      </div>

      {/* Quick Navigation Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Link href="/quote" className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}>
          <PackageSearch className="size-4 mr-1.5" /> Проценка
        </Link>
        <Link href="/cart" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
          <ShoppingCart className="size-4 mr-1.5" /> Корзина
        </Link>
        <Link href="/orders" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
          <ClipboardList className="size-4 mr-1.5" /> Заказы
        </Link>
        {admin || user?.role === "organization" ? (
          <Link href="/money" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            <Wallet className="size-4 mr-1.5" /> Деньги
          </Link>
        ) : null}
        <Link href="/catalog" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
          <Database className="size-4 mr-1.5" /> Каталог
        </Link>
        <Link href="/settings" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
          Настройки
        </Link>
      </div>

      {/* KPI Metrics Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          title="Подключено поставщиков"
          value={String(stats.connected)}
          hint="активные прайсы и API"
          icon={<ShieldCheck className="size-4 text-emerald-500" />}
        />
        <Stat
          title="В резерве / Оффлайн"
          value={String(stats.offline)}
          hint="добавлены без активного прайса"
          icon={<Database className="size-4 text-amber-500" />}
        />
        <Stat
          title="Позиций в прайсах"
          value={String(stats.fileRows || offers.length)}
          hint={`${stats.inStock} позиций в наличии`}
          icon={<PackageSearch className="size-4 text-primary" />}
        />
        <Stat
          title="Доступно брендов"
          value={String(stats.brands)}
          hint={`средняя цена ${formatMoney(stats.avg)}`}
          icon={<Sparkles className="size-4 text-purple-500" />}
        />
      </div>

      {/* Suppliers Overview Card */}
      <div className="grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2 rounded-2xl border border-border bg-card p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold tracking-tight">Статус поставщиков</h2>
              <Link href="/settings?tab=suppliers" className="text-xs font-medium text-primary hover:underline flex items-center gap-1">
                Управление <ArrowRight className="size-3" />
              </Link>
            </div>
            <p className="text-xs text-muted-foreground mb-6">
              Мониторинг подключений к API автодистрибьюторов и загрузки прайсов.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-4 border-t border-border/60 pt-6">
            <div>
              <p className="text-2xl font-bold font-mono tracking-tight text-foreground">{stats.connected}</p>
              <p className="text-xs text-muted-foreground mt-0.5">Подключено</p>
            </div>
            <div>
              <p className="text-2xl font-bold font-mono tracking-tight text-foreground">{stats.offline}</p>
              <p className="text-xs text-muted-foreground mt-0.5">Не подключено</p>
            </div>
            <div>
              <p className="text-2xl font-bold font-mono tracking-tight text-foreground">{suppliers.length}</p>
              <p className="text-xs text-muted-foreground mt-0.5">Всего в списке</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight mb-2">Контур системы</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {admin
                ? "Базовая поставка включает интеграции с Росско, Автопитер и Exist. Вы можете сбросить демо-данные в любой момент."
                : "Рабочий контур организации изолирован от системных настроек."}
            </p>
          </div>
          {admin ? (
            <div className="border-t border-border/60 pt-4 mt-6">
              <Button variant="outline" size="sm" onClick={resetDemo} className="w-full text-xs">
                Сбросить демо-данные
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Stat({ title, value, hint, icon }: { title: string; value: string; hint: string; icon?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-xs transition-all hover:shadow-md">
      <div className="flex items-center justify-between text-muted-foreground mb-2">
        <span className="text-xs font-semibold uppercase tracking-wider">{title}</span>
        {icon}
      </div>
      <p className="text-3xl font-extrabold tracking-tight font-mono text-foreground">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}
