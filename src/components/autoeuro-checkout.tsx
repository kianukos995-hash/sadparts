"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAvtoPrice } from "@/hooks/use-avtoprice";
import type { Order } from "@/lib/types";

export function AutoeuroCheckout({ order }: { order: Order }) {
  const { suppliers, refresh } = useAvtoPrice();
  const supplier = suppliers.find((item) => item.adapter === "autoeuro");
  const lines = order.lines.filter(
    (line) =>
      line.supplierId === supplier?.id &&
      (line.fulfillFrom ?? "supplier") === "supplier" &&
      (line.stockId || line.guid),
  );
  const [busy, setBusy] = useState(false);

  if (!supplier || lines.length === 0) return null;
  const ae = supplier;

  async function syncStatuses() {
    setBusy(true);
    try {
      const response = await fetch(`/api/orders/${order.id}/sync-statuses`, { method: "POST" });
      const data = (await response.json()) as {
        error?: string;
        updated?: number;
        details?: string[];
      };
      if (!response.ok) throw new Error(data.error || "Синк не удался");
      await refresh();
      toast.success(
        data.updated
          ? `Обновлено позиций: ${data.updated}`
          : data.details?.join("; ") || "Новых статусов нет",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Ошибка");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    setBusy(true);
    try {
      const response = await fetch("/api/autoeuro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_order",
          supplierId: ae.id,
          orderId: order.id,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        result?: { result?: boolean; orderId?: number | null; description?: string };
      };
      if (!response.ok) throw new Error(data.error || "АвтоЕвро create_order не удался");
      await refresh();
      if (data.result?.result) {
        toast.success(
          data.result.orderId
            ? `АвтоЕвро заказ ${data.result.orderId}`
            : data.result.description || "Отправлено в АвтоЕвро",
        );
      } else {
        toast.error(data.result?.description || "АвтоЕвро отклонил заказ");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Ошибка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3 rounded-xl border bg-muted/20 p-4">
      <div>
        <p className="text-sm font-semibold">АвтоЕвро · create_order</p>
        <p className="text-xs text-muted-foreground">
          {lines.length} поз. с offer_key → статус позиций «Размещено у поставщика»
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || order.status === "draft"} onClick={() => void send()}>
          {busy ? "…" : "Отправить в АвтоЕвро"}
        </Button>
        <Button
          variant="outline"
          disabled={busy || !(order.externalIds?.length)}
          onClick={() => void syncStatuses()}
        >
          Синк статусов
        </Button>
      </div>
    </div>
  );
}
