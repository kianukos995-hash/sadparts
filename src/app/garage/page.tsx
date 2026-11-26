"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Car, Plus, Search, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RoleGate } from "@/components/role-gate";
import { useAuth } from "@/hooks/use-auth";
import { useAvtoPrice } from "@/hooks/use-avtoprice";
import {
  emptyVehicle,
  removeVehicle,
  upsertVehicle,
  vehiclesOf,
  withActiveVehicle,
} from "@/lib/client-garage";
import { isPostedStatus, orderStatusLabel } from "@/lib/order-status";
import { cn } from "@/lib/utils";
import type { ClientVehicle } from "@/lib/types";

export default function GaragePage() {
  return (
    <RoleGate allow={["client", "guest", "admin", "organization", "manager"]}>
      <GarageInner />
    </RoleGate>
  );
}

function GarageInner() {
  const router = useRouter();
  const { user } = useAuth();
  const { ready, clients, orders, upsertClient } = useAvtoPrice();
  const client = clients.find((item) => item.id === user?.clientId);
  const [draft, setDraft] = useState<ClientVehicle | null>(null);
  const [filterVin, setFilterVin] = useState("");

  const vehicles = useMemo(() => vehiclesOf(client), [client]);
  const relatedOrders = useMemo(() => {
    if (!client) return [];
    const mine = orders.filter(
      (order) => order.clientId === client.id && isPostedStatus(order.status),
    );
    if (!filterVin.trim()) return mine.slice(0, 12);
    const vin = filterVin.replace(/\s+/g, "").toUpperCase();
    return mine
      .filter((order) => (order.vin || "").replace(/\s+/g, "").toUpperCase().includes(vin))
      .slice(0, 12);
  }, [client, orders, filterVin]);

  if (!ready) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <p className="text-sm text-muted-foreground animate-pulse">Загрузка гаража…</p>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="mx-auto flex max-w-lg flex-col gap-3 py-10">
        <p className="text-sm text-muted-foreground">
          Гараж привязан к карточке клиента. Войдите по ключу или зарегистрируйтесь.
        </p>
        <div className="flex gap-2">
          <Link href="/login" className={cn(buttonVariants())}>
            Войти
          </Link>
          <Link href="/profile" className={cn(buttonVariants({ variant: "outline" }))}>
            Профиль
          </Link>
        </div>
      </div>
    );
  }

  async function saveVehicle(vehicle: ClientVehicle) {
    if (!vehicle.make.trim() && !vehicle.vin?.trim()) {
      toast.error("Укажите марку или VIN");
      return;
    }
    const next = upsertVehicle(client!, {
      ...vehicle,
      make: vehicle.make.trim(),
      model: vehicle.model.trim(),
      vin: vehicle.vin?.trim(),
      plate: vehicle.plate?.trim(),
      year: vehicle.year?.trim(),
      color: vehicle.color?.trim(),
    });
    await upsertClient(next);
    setDraft(null);
    toast.success("Авто сохранено");
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border/80 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Гараж</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Авто и VIN для подстановки в заказы и фильтра истории.
          </p>
        </div>
        <Button
          onClick={() =>
            setDraft({ ...emptyVehicle(), active: vehicles.length === 0 })
          }
        >
          <Plus className="mr-1.5 size-4" />
          Добавить авто
        </Button>
      </div>

      {draft ? (
        <Card>
          <CardHeader>
            <CardTitle>{draft.id && vehicles.some((v) => v.id === draft.id) ? "Редактирование" : "Новое авто"}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5">
              <Label>Марка</Label>
              <Input
                value={draft.make}
                onChange={(event) => setDraft({ ...draft, make: event.target.value })}
              />
            </label>
            <label className="grid gap-1.5">
              <Label>Модель</Label>
              <Input
                value={draft.model}
                onChange={(event) => setDraft({ ...draft, model: event.target.value })}
              />
            </label>
            <label className="grid gap-1.5 sm:col-span-2">
              <Label>VIN</Label>
              <Input
                value={draft.vin ?? ""}
                onChange={(event) => setDraft({ ...draft, vin: event.target.value })}
                className="font-mono"
              />
            </label>
            <label className="grid gap-1.5">
              <Label>Госномер</Label>
              <Input
                value={draft.plate ?? ""}
                onChange={(event) => setDraft({ ...draft, plate: event.target.value })}
              />
            </label>
            <label className="grid gap-1.5">
              <Label>Год</Label>
              <Input
                value={draft.year ?? ""}
                onChange={(event) => setDraft({ ...draft, year: event.target.value })}
              />
            </label>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button onClick={() => void saveVehicle(draft)}>Сохранить</Button>
              <Button variant="outline" onClick={() => setDraft(null)}>
                Отмена
              </Button>
              <label className="ml-auto flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(draft.active)}
                  onChange={(event) => setDraft({ ...draft, active: event.target.checked })}
                />
                Активное
              </label>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-3">
        {vehicles.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
            Пока пусто — добавьте первое авто.
          </p>
        ) : (
          vehicles.map((vehicle) => (
            <div
              key={vehicle.id}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4",
                vehicle.active && "border-primary/40 bg-primary/5",
              )}
            >
              <span className="flex size-10 items-center justify-center rounded-lg bg-muted">
                <Car className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {[vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Без названия"}
                  {vehicle.active ? (
                    <span className="ml-2 text-xs font-medium text-primary">активное</span>
                  ) : null}
                </p>
                <p className="font-mono text-xs text-muted-foreground">
                  {[vehicle.vin, vehicle.plate, vehicle.year].filter(Boolean).join(" · ") || "—"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {vehicle.vin ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setFilterVin(vehicle.vin || "");
                      router.push(`/quote?sku=${encodeURIComponent(vehicle.vin!)}`);
                    }}
                  >
                    <Search className="size-3.5" />
                    VIN в проценку
                  </Button>
                ) : null}
                {!vehicle.active ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void upsertClient(withActiveVehicle(client, vehicle.id)).then(() =>
                        toast.success("Активное авто обновлено"),
                      )
                    }
                  >
                    Сделать активным
                  </Button>
                ) : null}
                <Button size="sm" variant="outline" onClick={() => setDraft(vehicle)}>
                  Изменить
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  onClick={() =>
                    void upsertClient(removeVehicle(client, vehicle.id)).then(() =>
                      toast.success("Удалено"),
                    )
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Заказы по VIN</CardTitle>
          <CardDescription>Фильтр по VIN активного или выбранного авто.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          <Input
            placeholder="Фильтр VIN"
            value={filterVin}
            onChange={(event) => setFilterVin(event.target.value)}
            className="font-mono max-w-sm"
          />
          {relatedOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground">Нет проведённых заказов с этим VIN.</p>
          ) : (
            <ul className="grid gap-2 text-sm">
              {relatedOrders.map((order) => (
                <li key={order.id}>
                  <Link href={`/orders/${order.id}`} className="text-primary hover:underline">
                    {order.number}
                  </Link>
                  <span className="text-muted-foreground">
                    {" "}
                    · {orderStatusLabel(order.status)}
                    {order.vin ? ` · ${order.vin}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/orders" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-fit")}>
            Все заказы
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
