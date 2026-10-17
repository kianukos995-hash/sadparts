"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { priceOrder } from "@/lib/order-price";
import { cn } from "@/lib/utils";
import type { CartTableProps } from "../types";

export function CartTable({ drafts, clients, settings, selectedId, onOpen, onDelete }: CartTableProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
      <table className="w-full text-sm">
        <thead className="bg-muted/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-5 py-3.5 font-semibold">Номер черновика</th>
            <th className="px-5 py-3.5 font-semibold">Клиент</th>
            <th className="px-5 py-3.5 text-right font-semibold">Позиций</th>
            <th className="px-5 py-3.5 text-right font-semibold">Сумма</th>
            <th className="px-5 py-3.5 w-32" />
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {drafts.map((item) => {
            const client = clients.find((entry) => entry.id === item.clientId);
            const priced = priceOrder(
              item,
              client,
              settings.priceBands,
              settings.markupPercent,
            );
            const active = item.id === selectedId;
            return (
              <tr
                key={item.id}
                className={cn(
                  "transition-colors hover:bg-muted/40",
                  active && "bg-primary/5 hover:bg-primary/10"
                )}
              >
                <td className="px-5 py-4 font-mono font-bold tracking-tight">{item.number}</td>
                <td className="px-5 py-4 font-medium">{client?.name || "Без клиента"}</td>
                <td className="px-5 py-4 text-right tabular-nums">{item.lines.length}</td>
                <td className="px-5 py-4 text-right tabular-nums font-semibold text-foreground">
                  {formatMoney(priced.totals.sell)}
                </td>
                <td className="px-5 py-4 text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      size="sm"
                      variant={active ? "default" : "outline"}
                      onClick={() => onOpen(item.id)}
                    >
                      Открыть
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => onDelete(item.id, item.number)}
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
