"use client";

import Link from "next/link";
import { Trash2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatMoney } from "@/lib/format";
import { priceOrder } from "@/lib/order-price";
import { STATUS_CONFIG, type OrdersTableProps } from "../types";

export function OrdersTable({
  orders,
  clients,
  settings,
  onOpen,
  onDelete,
  onAccept,
  onReady,
  onIssue,
}: OrdersTableProps) {
  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border/80 bg-card/40 py-16 text-center shadow-xs">
        <p className="text-sm font-medium text-foreground">Заказов в этом статусе нет</p>
        <p className="text-xs text-muted-foreground">Создайте новый заказ или перейдите к оформлению в проценке.</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
      <table className="w-full text-sm">
        <thead className="bg-muted/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-5 py-3.5 font-semibold">Номер</th>
            <th className="px-5 py-3.5 font-semibold">Клиент</th>
            <th className="px-5 py-3.5 font-semibold">Статус</th>
            <th className="px-5 py-3.5 text-right font-semibold">Сумма</th>
            <th className="px-5 py-3.5 text-right font-semibold">Обновлен</th>
            <th className="px-5 py-3.5 text-right font-semibold">Действия</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {orders.map((order) => {
            const client = clients.find((item) => item.id === order.clientId);
            const priced = priceOrder(
              order,
              client,
              settings.priceBands,
              order.markupPercent || settings.markupPercent,
            );
            const href = order.status === "draft" ? `/cart?id=${order.id}` : `/orders/${order.id}`;

            const isPaid = (order.paidAmount ?? 0) > 0 && order.status !== "draft";
            const cfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.draft;

            return (
              <tr key={order.id} className="group transition-colors hover:bg-muted/40">
                <td className="px-5 py-4 font-mono font-bold tracking-tight">
                  <Link href={href} className="flex items-center gap-1.5 text-primary hover:underline">
                    {order.number}
                    <ExternalLink className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                  </Link>
                </td>
                <td className="px-5 py-4 font-medium text-foreground">
                  {client?.name || <span className="text-muted-foreground italic">Без клиента</span>}
                </td>
                <td className="px-5 py-4">
                  <Badge variant={isPaid ? "success" : cfg.variant} className="font-medium">
                    {isPaid ? "Оплачен" : cfg.label}
                  </Badge>
                </td>
                <td className="px-5 py-4 text-right font-mono font-semibold tabular-nums text-foreground">
                  {formatMoney(priced.totals.sell)}
                </td>
                <td className="px-5 py-4 text-right font-mono text-xs text-muted-foreground tabular-nums">
                  {formatDateTime(order.updatedAt)}
                </td>
                <td className="px-5 py-4 text-right">
                  <div className="flex items-center justify-end gap-2">
                    {onAccept && order.status === "processing" ? (
                      <Button size="sm" onClick={() => onAccept(order)}>
                        В работу
                      </Button>
                    ) : null}
                    {onReady &&
                    order.status !== "draft" &&
                    order.status !== "prishlo" &&
                    order.status !== "vydano" ? (
                      <Button size="sm" variant="secondary" onClick={() => onReady(order)}>
                        К выдаче
                      </Button>
                    ) : null}
                    {onIssue && (order.status === "prishlo" || order.status === "commit") ? (
                      <Button size="sm" onClick={() => onIssue(order)}>
                        Выдать
                      </Button>
                    ) : null}
                    <Button size="sm" variant="outline" onClick={() => onOpen(order)}>
                      Открыть
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => onDelete(order.id, order.number)}
                      title="Удалить заказ"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
