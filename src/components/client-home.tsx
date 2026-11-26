"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Car,
  CircleDot,
  ClipboardList,
  Cog,
  Droplets,
  Filter,
  Gauge,
  MapPin,
  Package,
  Search,
  Settings2,
  ShoppingCart,
  Snowflake,
  UserRound,
  Wrench,
  Zap,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { useAvtoPrice } from "@/hooks/use-avtoprice";
import { activeVehicle, vehiclesOf } from "@/lib/client-garage";
import { isDraftStatus, isPostedStatus, orderStatusLabel } from "@/lib/order-status";
import { CATEGORIES, type Category } from "@/lib/types";
import { cn } from "@/lib/utils";

const CATEGORY_CARDS: {
  name: Category;
  hint: string;
  icon: typeof Search;
}[] = [
  { name: "Тормозная система", hint: "Колодки, диски, суппорты", icon: CircleDot },
  { name: "Фильтры", hint: "Масляные, воздушные, салон", icon: Filter },
  { name: "Масла и жидкости", hint: "Моторные, трансмиссия, тормозная", icon: Droplets },
  { name: "Подвеска и рулевое", hint: "Стойки, рычаги, наконечники", icon: Gauge },
  { name: "Двигатель", hint: "ГРМ, прокладки, помпы", icon: Cog },
  { name: "Электрика и зажигание", hint: "Свечи, катушки, датчики", icon: Zap },
  { name: "Охлаждение", hint: "Радиаторы, термостаты, патрубки", icon: Snowflake },
  { name: "Трансмиссия", hint: "Сцепление, ШРУСы, масла КПП", icon: Settings2 },
  { name: "Кузов и оптика", hint: "Фонари, зеркала, щётки", icon: Car },
  { name: "Расходники", hint: "Ремкомплекты и мелочёвка", icon: Wrench },
];

export function ClientHome() {
  const { user } = useAuth();
  const { clients, orders, drafts } = useAvtoPrice();
  const router = useRouter();
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const guest = user?.role === "guest";
  const client = clients.find((item) => item.id === user?.clientId);
  const greeting = useMemo(() => {
    const who = user?.fio || user?.name || (guest ? "гость" : "клиент");
    return guest ? `Здравствуйте, ${who}` : `Здравствуйте, ${who}`;
  }, [guest, user?.fio, user?.name]);

  const dash = useMemo(() => {
    const mine = user?.clientId
      ? orders.filter((order) => order.clientId === user.clientId)
      : orders;
    const cart = drafts.filter((order) =>
      user?.clientId ? order.clientId === user.clientId : isDraftStatus(order.status),
    );
    const posted = mine.filter((order) => isPostedStatus(order.status));
    const recent = posted
      .slice()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 5);
    const vehicle = activeVehicle(client);
    return {
      cartCount: cart.length,
      orderCount: posted.length,
      garageCount: vehiclesOf(client).length,
      vehicle,
      recent,
    };
  }, [client, drafts, orders, user?.clientId]);

  function goQuote(extra?: { category?: string }) {
    const params = new URLSearchParams();
    if (sku.trim()) params.set("sku", sku.trim());
    if (name.trim()) params.set("name", name.trim());
    if (extra?.category) params.set("category", extra.category);
    const qs = params.toString();
    router.push(qs ? `/quote?${qs}` : "/quote");
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Главная</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {greeting}. Выберите категорию запчастей или сразу проценьте артикул — поставщиков не
            показываем, только срок поставки, наличие и цену.
          </p>
        </div>
        <Link href="/quote" className={cn(buttonVariants({ variant: "outline" }))}>
          <Search />
          Открыть проценку
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {[
          {
            href: "/cart",
            label: "Корзина",
            value: String(dash.cartCount),
            icon: ShoppingCart,
          },
          {
            href: "/orders",
            label: "Заказы",
            value: String(dash.orderCount),
            icon: ClipboardList,
          },
          {
            href: "/garage",
            label: "Гараж",
            value: dash.vehicle
              ? [dash.vehicle.make, dash.vehicle.model].filter(Boolean).join(" ") ||
                `${dash.garageCount}`
              : String(dash.garageCount),
            icon: Car,
          },
          {
            href: "/addresses",
            label: "Адреса",
            value: "Доставка",
            icon: MapPin,
          },
          {
            href: "/profile",
            label: "Профиль",
            value: user?.fio || user?.name || "—",
            icon: UserRound,
          },
        ].map((tile) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.href}
              href={tile.href}
              className="flex items-start gap-3 rounded-xl border bg-card p-4 transition hover:border-primary/40 hover:bg-muted/30"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                <Icon className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs text-muted-foreground">{tile.label}</span>
                <span className="mt-0.5 block truncate text-sm font-semibold">{tile.value}</span>
              </span>
            </Link>
          );
        })}
      </div>

      {dash.recent.length ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Недавние заказы</CardTitle>
            <CardDescription>Последние проведённые по вашей карточке.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm">
            {dash.recent.map((order) => (
              <Link
                key={order.id}
                href={`/orders/${order.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 hover:bg-muted/40"
              >
                <span className="font-mono font-semibold text-primary">{order.number}</span>
                <span className="text-muted-foreground">{orderStatusLabel(order.status)}</span>
              </Link>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Проценка</CardTitle>
          <CardDescription>
            Артикул, OEM или название. Полный прайс закрыт: ищем только то, что вы запросили.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
            <div>
              <Label className="mb-1 block text-xs text-muted-foreground">Артикул / OEM</Label>
              <Input
                placeholder="например 0986424811 или 4E0698151C"
                value={sku}
                onChange={(event) => setSku(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") goQuote();
                }}
              />
            </div>
            <div>
              <Label className="mb-1 block text-xs text-muted-foreground">Название</Label>
              <Input
                placeholder="колодки, фильтр, стойка…"
                value={name}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") goQuote();
                }}
              />
            </div>
            <Button type="button" onClick={() => goQuote()} disabled={!sku.trim() && !name.trim()}>
              <Search />
              Искать
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Срок в результатах — дни до склада. Имена поставщиков скрыты.
          </p>
        </CardContent>
      </Card>

      <div>
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Что найти</h2>
            <p className="text-sm text-muted-foreground">
              Поиск по категориям. Список всего каталога не открываем.
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORY_CARDS.filter((item) => CATEGORIES.includes(item.name)).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.name}
                type="button"
                onClick={() => goQuote({ category: item.name })}
                className="flex items-start gap-3 rounded-xl border bg-card p-4 text-left transition hover:border-amber-400 hover:bg-amber-50"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-800">
                  <Icon className="size-5" />
                </span>
                <span>
                  <span className="block text-sm font-semibold">{item.name}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{item.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {guest ? (
        <Card>
          <CardHeader>
            <CardTitle>Нужна скидка СТО?</CardTitle>
            <CardDescription>
              Гость видит рыночную цену. Регистрация или ключ от организации открывают клиентский
              кабинет.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Link href="/register" className={cn(buttonVariants())}>
              Регистрация
            </Link>
            <Link href="/login" className={cn(buttonVariants({ variant: "outline" }))}>
              Войти по ключу
            </Link>
          </CardContent>
        </Card>
      ) : (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Package className="size-4" />
          Корзина и заказы — в меню слева. В проценке можно сразу класть позиции.
        </p>
      )}
    </div>
  );
}
