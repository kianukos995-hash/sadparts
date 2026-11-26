"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { RoleGate } from "@/components/role-gate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAvtoPrice } from "@/hooks/use-avtoprice";
import { formatDateTime } from "@/lib/format";
import { orderStatusLabel, STATUS_SHIPPED } from "@/lib/order-status";
import type { Order } from "@/lib/types";

export default function ShipmentsPage() {
  return (
    <RoleGate allow={["admin", "organization", "manager"]}>
      <ShipmentsInner />
    </RoleGate>
  );
}

function ShipmentsInner() {
  const { ready, orders, clients, refresh } = useAvtoPrice();
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const rows = useMemo(() => {
    return orders
      .filter(
        (order) =>
          order.status === STATUS_SHIPPED ||
          order.status === "supplier-accept" ||
          Boolean(order.shippedAt) ||
          order.status === "prishlo" ||
          order.status === "commit" ||
          order.status === "v-zakaze" ||
          order.status === "supplier-commit",
      )
      .slice()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [orders]);

  const inTransit = rows.filter((order) => order.status === STATUS_SHIPPED);

  async function ship(order: Order) {
    setBusyId(order.id);
    try {
      const response = await fetch(`/api/orders/${order.id}/ship`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ carrier, tracking }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Не отгрузить");
      toast.success(`Отгрузка ${order.number}`);
      setTracking("");
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Ошибка");
    } finally {
      setBusyId(null);
    }
  }

  if (!ready) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <p className="animate-pulse text-sm text-muted-foreground">Загрузка отгрузок…</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Отгрузки</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Цепочка: заказ → поставщик → отгрузка клиенту (`transit`) → выдача. В пути:{" "}
          {inTransit.length}.
        </p>
      </div>

      <div className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
        <label className="grid gap-1.5">
          <Label>ТК / курьер (для новой отгрузки)</Label>
          <Input value={carrier} onChange={(event) => setCarrier(event.target.value)} placeholder="СДЭК, ПЭК…" />
        </label>
        <label className="grid gap-1.5">
          <Label>Трек-номер</Label>
          <Input
            value={tracking}
            onChange={(event) => setTracking(event.target.value)}
            placeholder="опционально"
            className="font-mono"
          />
        </label>
      </div>

      <div className="grid gap-3">
        {rows.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
            Нет заказов для отгрузки.
          </p>
        ) : (
          rows.map((order) => {
            const client = clients.find((item) => item.id === order.clientId);
            return (
              <div key={order.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
                <div className="min-w-0 flex-1">
                  <Link href={`/orders/${order.id}`} className="font-mono font-semibold text-primary hover:underline">
                    {order.number}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {client?.name || "Без клиента"} · {orderStatusLabel(order.status)}
                    {order.shipmentCarrier ? ` · ${order.shipmentCarrier}` : ""}
                    {order.shipmentTracking ? ` · ${order.shipmentTracking}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {order.shippedAt ? `отгружен ${formatDateTime(order.shippedAt)}` : formatDateTime(order.updatedAt)}
                  </p>
                </div>
                {order.status !== STATUS_SHIPPED && order.status !== "vydano" ? (
                  <Button size="sm" disabled={busyId === order.id} onClick={() => void ship(order)}>
                    Отгрузить
                  </Button>
                ) : null}
                {order.status === STATUS_SHIPPED ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busyId === order.id}
                    onClick={() => {
                      setBusyId(order.id);
                      void fetch(`/api/orders/${order.id}/ready`, { method: "POST" })
                        .then(async (response) => {
                          const data = (await response.json().catch(() => ({}))) as { error?: string };
                          if (!response.ok) throw new Error(data.error || "Ошибка");
                          toast.success("Готов к выдаче");
                          await refresh();
                        })
                        .catch((error: unknown) =>
                          toast.error(error instanceof Error ? error.message : "Ошибка"),
                        )
                        .finally(() => setBusyId(null));
                    }}
                  >
                    К выдаче
                  </Button>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
