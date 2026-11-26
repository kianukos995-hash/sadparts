"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { RoleGate } from "@/components/role-gate";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/use-auth";
import { useAvtoPrice } from "@/hooks/use-avtoprice";
import {
  addressesOf,
  emptyAddress,
  formatAddress,
  removeAddress,
  upsertAddress,
  withDefaultAddress,
} from "@/lib/client-addresses";
import {
  CLIENT_CARD_TABS,
  clientMoney,
  clientOrderKpis,
  clientOrders,
  type ClientCardTab,
} from "@/lib/client-card";
import {
  emptyVehicle,
  removeVehicle,
  upsertVehicle,
  vehiclesOf,
  withActiveVehicle,
} from "@/lib/client-garage";
import { formatDateTime, formatMoney } from "@/lib/format";
import { emptyDraft } from "@/lib/order";
import { isPostedStatus, orderStatusLabel, STATUS_SHIPPED } from "@/lib/order-status";
import { formatBandLabel } from "@/lib/price-bands";
import { cn } from "@/lib/utils";
import type { ActivityEvent, Client, ClientAddress, ClientVehicle } from "@/lib/types";

export default function ClientCardPage() {
  return (
    <RoleGate allow={["admin", "organization", "manager", "client"]}>
      <ClientCardInner />
    </RoleGate>
  );
}

function ClientCardInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const {
    ready,
    clients,
    orders,
    moneyMovements,
    settings,
    upsertClient,
    upsertOrder,
    refresh,
  } = useAvtoPrice();
  const client = clients.find((item) => item.id === params.id);
  const [draft, setDraft] = useState<Client | null>(null);
  const [tab, setTab] = useState<ClientCardTab>("main");
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [addrDraft, setAddrDraft] = useState<ClientAddress | null>(null);
  const [carDraft, setCarDraft] = useState<ClientVehicle | null>(null);

  useEffect(() => {
    if (client) setDraft({ ...client });
  }, [client]);

  useEffect(() => {
    if (!params.id) return;
    void fetch(`/api/activity?clientId=${encodeURIComponent(params.id)}`)
      .then(async (response) => {
        const data = (await response.json()) as { events?: ActivityEvent[] };
        setEvents(data.events ?? []);
      })
      .catch(() => setEvents([]));
  }, [params.id]);

  const mine = useMemo(
    () => (client ? clientOrders(orders, client.id) : []),
    [client, orders],
  );
  const kpis = useMemo(
    () =>
      client
        ? clientOrderKpis(orders, client, settings.priceBands, settings.markupPercent)
        : null,
    [client, orders, settings.markupPercent, settings.priceBands],
  );
  const money = useMemo(
    () => (client ? clientMoney(moneyMovements, client.id) : []),
    [client, moneyMovements],
  );
  const shipments = useMemo(
    () =>
      mine.filter(
        (order) =>
          order.status === STATUS_SHIPPED ||
          Boolean(order.shippedAt) ||
          order.status === "prishlo",
      ),
    [mine],
  );

  if (!ready) {
    return <p className="text-sm text-muted-foreground animate-pulse">Загрузка карточки…</p>;
  }
  if (!client || !draft) {
    return (
      <div className="mx-auto flex max-w-lg flex-col gap-3 py-10">
        <p className="text-sm text-muted-foreground">Клиент не найден.</p>
        <Link href="/clients" className={cn(buttonVariants({ variant: "outline" }))}>
          К списку
        </Link>
      </div>
    );
  }

  async function saveClient(next: Client) {
    await upsertClient(next);
    setDraft(next);
    toast.success("Сохранено");
  }

  function createDraftOrder() {
    if (!client) return;
    const target = client;
    const created = emptyDraft(
      orders,
      clients,
      settings.markupPercent,
      target.id,
      {
        organizationId: target.organizationId || user?.organizationId,
        createdByUserId: user?.id,
      },
    );
    void upsertOrder(created).then(() => {
      toast.success(`Черновик ${created.number}`);
      router.push(`/cart?id=${created.id}`);
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => router.push("/clients")}>
              ← Клиенты
            </Button>
            <h1 className="text-2xl font-semibold tracking-tight">{client.name}</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {client.fio || client.email || "без ФИО"} · {client.phone || "нет телефона"}
          </p>
          {kpis ? (
            <p className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
              <span className="rounded-md border px-2 py-0.5">черн. {kpis.drafts}</span>
              <span className="rounded-md border px-2 py-0.5">входящ. {kpis.incoming}</span>
              <span className="rounded-md border px-2 py-0.5">активн. {kpis.active}</span>
              <span className="rounded-md border px-2 py-0.5">к выдаче {kpis.ready}</span>
              <span className="rounded-md border px-2 py-0.5">выдано {kpis.issued}</span>
              <span className="rounded-md border px-2 py-0.5">
                оборот {formatMoney(kpis.sellTotal)} · долг {formatMoney(kpis.debt)}
              </span>
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/quote?clientId=${client.id}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            Проценка
          </Link>
          <Button size="sm" onClick={createDraftOrder}>
            Новый заказ
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(value) => setTab(value as ClientCardTab)}>
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 bg-transparent p-0">
          {CLIENT_CARD_TABS.map((item) => (
            <TabsTrigger
              key={item.id}
              value={item.id}
              className="rounded-md border data-[state=active]:border-primary data-[state=active]:bg-primary/10"
            >
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="main" className="mt-4 grid gap-3 sm:grid-cols-2">
          {(
            [
              ["name", "Название"],
              ["fio", "ФИО"],
              ["phone", "Телефон"],
              ["inn", "ИНН"],
              ["email", "Email"],
              ["telegramChatId", "Telegram Chat ID"],
              ["accessKey", "Ключ"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="grid gap-1.5">
              <Label>{label}</Label>
              <Input
                value={String(draft[key] ?? "")}
                onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
              />
            </label>
          ))}
          <label className="grid gap-1.5 sm:col-span-2">
            <Label>Комментарий</Label>
            <Textarea
              rows={3}
              value={draft.notes}
              onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
            />
          </label>
          <Button className="sm:col-span-2 w-fit" onClick={() => void saveClient(draft)}>
            Сохранить основное
          </Button>
        </TabsContent>

        <TabsContent value="pricing" className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5">
            <Label>Скидка %</Label>
            <Input
              type="number"
              value={draft.discountPercent}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  discountPercent: Math.max(0, Number.parseFloat(event.target.value) || 0),
                })
              }
            />
          </label>
          <label className="grid gap-1.5">
            <Label>Наценка ключа %</Label>
            <Input
              type="number"
              value={draft.markupPercent ?? ""}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  markupPercent:
                    event.target.value === ""
                      ? undefined
                      : Number.parseFloat(event.target.value) || 0,
                })
              }
            />
          </label>
          <label className="grid gap-1.5">
            <Label>Вид цены</Label>
            <select
              className="h-9 rounded-lg border bg-transparent px-3 text-sm"
              value={draft.priceView ?? "clean"}
              onChange={(event) =>
                setDraft({ ...draft, priceView: event.target.value as Client["priceView"] })
              }
            >
              <option value="clean">Чистая</option>
              <option value="retail">Розница − скидка</option>
            </select>
          </label>
          <div className="grid gap-2 sm:col-span-2">
            <Label>Коридоры</Label>
            {settings.priceBands.map((band) => (
              <label key={band.id} className="grid grid-cols-[1fr_6rem] items-center gap-2 text-sm">
                <span className="text-muted-foreground">
                  {formatBandLabel(band)} · {band.markupPercent}%
                </span>
                <Input
                  type="number"
                  value={draft.bandMarkups?.[band.id] ?? ""}
                  onChange={(event) => {
                    const raw = event.target.value;
                    setDraft((prev) => {
                      if (!prev) return prev;
                      const next = { ...(prev.bandMarkups ?? {}) };
                      if (raw === "") delete next[band.id];
                      else next[band.id] = Number.parseFloat(raw) || 0;
                      return { ...prev, bandMarkups: next };
                    });
                  }}
                />
              </label>
            ))}
          </div>
          <Button className="w-fit" onClick={() => void saveClient(draft)}>
            Сохранить цены
          </Button>
          <Link
            href={`/quote?clientId=${client.id}`}
            className={cn(buttonVariants({ variant: "outline" }), "w-fit")}
          >
            Открыть проценку с этим клиентом
          </Link>
        </TabsContent>

        <TabsContent value="addresses" className="mt-4 grid gap-3">
          <Button
            size="sm"
            className="w-fit"
            onClick={() => setAddrDraft({ ...emptyAddress(), default: addressesOf(client).length === 0 })}
          >
            Добавить адрес
          </Button>
          {addrDraft ? (
            <div className="grid gap-2 rounded-xl border p-3 sm:grid-cols-2">
              <Input
                placeholder="Название"
                value={addrDraft.title}
                onChange={(event) => setAddrDraft({ ...addrDraft, title: event.target.value })}
              />
              <Input
                placeholder="Город"
                value={addrDraft.city ?? ""}
                onChange={(event) => setAddrDraft({ ...addrDraft, city: event.target.value })}
              />
              <Input
                placeholder="Улица"
                value={addrDraft.street ?? ""}
                onChange={(event) => setAddrDraft({ ...addrDraft, street: event.target.value })}
              />
              <Input
                placeholder="Дом"
                value={addrDraft.house ?? ""}
                onChange={(event) => setAddrDraft({ ...addrDraft, house: event.target.value })}
              />
              <div className="flex gap-2 sm:col-span-2">
                <Button
                  size="sm"
                  onClick={() =>
                    void saveClient(
                      upsertAddress(client, {
                        ...addrDraft,
                        title: addrDraft.title || formatAddress(addrDraft) || "Адрес",
                      }),
                    ).then(() => setAddrDraft(null))
                  }
                >
                  Сохранить
                </Button>
                <Button size="sm" variant="outline" onClick={() => setAddrDraft(null)}>
                  Отмена
                </Button>
              </div>
            </div>
          ) : null}
          {addressesOf(client).map((address) => (
            <div key={address.id} className="flex flex-wrap items-center gap-2 rounded-xl border p-3">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">
                  {address.title}
                  {address.default ? " · по умолчанию" : ""}
                </p>
                <p className="text-muted-foreground">{formatAddress(address)}</p>
              </div>
              {!address.default ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void saveClient(withDefaultAddress(client, address.id))}
                >
                  Default
                </Button>
              ) : null}
              <Button size="sm" variant="outline" onClick={() => setAddrDraft(address)}>
                Изм.
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void saveClient(removeAddress(client, address.id))}
              >
                Удал.
              </Button>
            </div>
          ))}
        </TabsContent>

        <TabsContent value="garage" className="mt-4 grid gap-3">
          <Button
            size="sm"
            className="w-fit"
            onClick={() => setCarDraft({ ...emptyVehicle(), active: vehiclesOf(client).length === 0 })}
          >
            Добавить авто
          </Button>
          {carDraft ? (
            <div className="grid gap-2 rounded-xl border p-3 sm:grid-cols-2">
              <Input
                placeholder="Марка"
                value={carDraft.make}
                onChange={(event) => setCarDraft({ ...carDraft, make: event.target.value })}
              />
              <Input
                placeholder="Модель"
                value={carDraft.model}
                onChange={(event) => setCarDraft({ ...carDraft, model: event.target.value })}
              />
              <Input
                placeholder="VIN"
                className="font-mono sm:col-span-2"
                value={carDraft.vin ?? ""}
                onChange={(event) => setCarDraft({ ...carDraft, vin: event.target.value })}
              />
              <div className="flex gap-2 sm:col-span-2">
                <Button
                  size="sm"
                  onClick={() =>
                    void saveClient(upsertVehicle(client, carDraft)).then(() => setCarDraft(null))
                  }
                >
                  Сохранить
                </Button>
                <Button size="sm" variant="outline" onClick={() => setCarDraft(null)}>
                  Отмена
                </Button>
              </div>
            </div>
          ) : null}
          {vehiclesOf(client).map((vehicle) => (
            <div key={vehicle.id} className="flex flex-wrap items-center gap-2 rounded-xl border p-3">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">
                  {[vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Авто"}
                  {vehicle.active ? " · активное" : ""}
                </p>
                <p className="font-mono text-xs text-muted-foreground">{vehicle.vin || "—"}</p>
              </div>
              {vehicle.vin ? (
                <Link
                  href={`/quote?sku=${encodeURIComponent(vehicle.vin)}&clientId=${client.id}`}
                  className={cn(buttonVariants({ size: "sm", variant: "outline" }))}
                >
                  VIN → проценка
                </Link>
              ) : null}
              {!vehicle.active ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void saveClient(withActiveVehicle(client, vehicle.id))}
                >
                  Активное
                </Button>
              ) : null}
              <Button size="sm" variant="outline" onClick={() => setCarDraft(vehicle)}>
                Изм.
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void saveClient(removeVehicle(client, vehicle.id))}
              >
                Удал.
              </Button>
            </div>
          ))}
        </TabsContent>

        <TabsContent value="orders" className="mt-4 grid gap-2">
          {mine.length === 0 ? (
            <p className="text-sm text-muted-foreground">Заказов нет.</p>
          ) : (
            mine.slice(0, 40).map((order) => (
              <Link
                key={order.id}
                href={order.status === "draft" ? `/cart?id=${order.id}` : `/orders/${order.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted/40"
              >
                <span className="font-mono font-semibold text-primary">{order.number}</span>
                <span className="text-muted-foreground">{orderStatusLabel(order.status)}</span>
                <span className="text-xs text-muted-foreground">{formatDateTime(order.updatedAt)}</span>
              </Link>
            ))
          )}
        </TabsContent>

        <TabsContent value="shipments" className="mt-4 grid gap-2">
          <div className="flex flex-wrap gap-2">
            <Link href="/shipments" className={cn(buttonVariants({ size: "sm", variant: "outline" }))}>
              Все отгрузки
            </Link>
          </div>
          {shipments.length === 0 ? (
            <p className="text-sm text-muted-foreground">Нет отгрузок / «к выдаче».</p>
          ) : (
            shipments.map((order) => (
              <div key={order.id} className="rounded-lg border px-3 py-2 text-sm">
                <Link href={`/orders/${order.id}`} className="font-mono font-semibold text-primary">
                  {order.number}
                </Link>
                <p className="text-muted-foreground">
                  {orderStatusLabel(order.status)}
                  {order.shipmentCarrier ? ` · ${order.shipmentCarrier}` : ""}
                  {order.shipmentTracking ? ` · ${order.shipmentTracking}` : ""}
                </p>
              </div>
            ))
          )}
        </TabsContent>

        <TabsContent value="docs" className="mt-4 grid gap-2">
          {mine.filter((order) => isPostedStatus(order.status)).length === 0 ? (
            <p className="text-sm text-muted-foreground">Нет проведённых заказов для печати.</p>
          ) : (
            mine
              .filter((order) => isPostedStatus(order.status))
              .slice(0, 30)
              .map((order) => (
                <div key={order.id} className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                  <span className="font-mono">{order.number}</span>
                  <Link
                    href={`/orders/print/${order.id}`}
                    className={cn(buttonVariants({ size: "sm", variant: "outline" }))}
                  >
                    Печать
                  </Link>
                  <a
                    href={`/api/orders/${order.id}/invoice`}
                    className={cn(buttonVariants({ size: "sm", variant: "ghost" }))}
                  >
                    XLSX
                  </a>
                </div>
              ))
          )}
        </TabsContent>

        <TabsContent value="money" className="mt-4 grid gap-2">
          <Link href="/money" className={cn(buttonVariants({ size: "sm", variant: "outline" }), "w-fit")}>
            Касса
          </Link>
          {money.length === 0 ? (
            <p className="text-sm text-muted-foreground">Движений по клиенту нет.</p>
          ) : (
            money.slice(0, 40).map((item) => (
              <div key={item.id} className="rounded-lg border px-3 py-2 text-sm">
                <p className="font-medium">
                  {item.direction === "income" ? "+" : "−"}
                  {formatMoney(item.amount)} · {item.counterparty || "—"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(item.at)} · {item.comment || item.purpose || ""}
                </p>
              </div>
            ))
          )}
        </TabsContent>

        <TabsContent value="activity" className="mt-4 grid gap-2">
          <Link href="/history" className={cn(buttonVariants({ size: "sm", variant: "outline" }), "w-fit")}>
            Общая история
          </Link>
          {events.length === 0 ? (
            <p className="text-sm text-muted-foreground">Нет записей activity по clientId.</p>
          ) : (
            events.slice(0, 50).map((event) => (
              <div key={event.id} className="rounded-lg border px-3 py-2 text-sm">
                <p className="font-medium">
                  {event.action}
                  {event.sku ? ` · ${event.sku}` : ""}
                </p>
                <p className="text-muted-foreground">{event.detail}</p>
                <p className="text-xs text-muted-foreground">{formatDateTime(event.at)}</p>
              </div>
            ))
          )}
        </TabsContent>

        <TabsContent value="links" className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            { href: `/quote?clientId=${client.id}`, title: "Проценка", hint: "Цены клиента" },
            { href: "/suppliers", title: "Поставщики CRM", hint: "Закуп / API" },
            { href: "/orders", title: "Заказы desk", hint: "Входящие / выдача" },
            { href: "/shipments", title: "Отгрузки", hint: "transit + трек" },
            { href: "/invoices", title: "Накладные", hint: "Документы" },
            { href: "/site", title: "Витрина", hint: "Конструктор /v" },
            { href: "/staff", title: "Ключи", hint: "Доступ в ЛК" },
            { href: "/garage", title: "Гараж ЛК", hint: "Тот же vehicles store" },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-xl border p-4 transition hover:border-primary/40 hover:bg-muted/30"
            >
              <p className="font-semibold">{item.title}</p>
              <p className="text-xs text-muted-foreground">{item.hint}</p>
            </Link>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
