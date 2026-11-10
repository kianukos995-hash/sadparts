"use client";

import { useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SupplierLogo } from "@/components/supplier-logo";
import { useAvtoPrice } from "@/hooks/use-avtoprice";
import { isLiveAdapter } from "@/lib/constants";
import {
  channelToneClass,
  onlineStats,
  supplierChannels,
} from "@/lib/supplier-status";
import { canEditSupplier } from "@/lib/suppliers-scope";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

/** Блок «Онлайн API» на главной: кто отзывается / нет. */
export function OnlineApiStatus() {
  const { suppliers, organizations, refresh } = useAvtoPrice();
  const { user } = useAuth();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyAll, setBusyAll] = useState(false);
  const stats = onlineStats(suppliers);
  const list = suppliers.filter((item) => item.active);

  async function probeOne(supplierId: string) {
    const response = await fetch("/api/supplier-probe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ supplierId }),
    });
    const data = (await response.json()) as { ok?: boolean; message?: string; error?: string };
    if (!response.ok || !data.ok) {
      throw new Error(data.message || data.error || "Probe failed");
    }
    return data.message || "OK";
  }

  async function runAll() {
    const targets = list.filter(
      (item) =>
        (isLiveAdapter(item.adapter) || item.source === "api") &&
        canEditSupplier(item, user, organizations) &&
        (item.apiKey.trim() || item.apiKey2.trim()),
    );
    if (!targets.length) {
      toast.message("Нет поставщиков с ключом для проверки");
      return;
    }
    setBusyAll(true);
    let ok = 0;
    let fail = 0;
    for (const item of targets) {
      setBusyId(item.id);
      try {
        await probeOne(item.id);
        ok += 1;
      } catch {
        fail += 1;
      }
    }
    setBusyId(null);
    setBusyAll(false);
    await refresh();
    toast.message(`Проверка: OK ${ok}, ошибок ${fail}`);
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-xs">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Онлайн API</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Live = последний probe OK. «0 поз.» прайса не значит офлайн.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">API live {stats.apiLive}</Badge>
          <Badge variant="outline">IP whitelist {stats.apiWhitelist}</Badge>
          <Badge variant="outline">ошибки {stats.apiError}</Badge>
          <Badge variant="outline">прайс {stats.fileOk}</Badge>
          <Button
            size="sm"
            variant="outline"
            disabled={busyAll}
            onClick={() => void runAll()}
          >
            <RefreshCw className={cn("size-3.5", busyAll && "animate-spin")} />
            {busyAll ? "Проверяю…" : "Проверить ключи"}
          </Button>
        </div>
      </div>

      {list.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Поставщиков пока нет.{" "}
          <Link href="/settings?tab=suppliers" className="text-primary hover:underline">
            Добавить в настройках
          </Link>
        </p>
      ) : (
        <ul className="grid gap-2">
          {list.map((supplier) => {
            const channels = supplierChannels(supplier);
            const editable = canEditSupplier(supplier, user, organizations);
            const canProbe =
              editable &&
              (isLiveAdapter(supplier.adapter) || supplier.source === "api") &&
              Boolean(supplier.apiKey.trim() || supplier.apiKey2.trim());
            return (
              <li
                key={supplier.id}
                className="flex flex-col gap-2 rounded-xl border px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <SupplierLogo supplier={supplier} />
                  <div className="min-w-0">
                    <Link
                      href={`/suppliers/${supplier.id}`}
                      className="font-medium hover:underline"
                    >
                      {supplier.name}
                    </Link>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {channels.map((ch) => (
                        <span
                          key={`${supplier.id}-${ch.kind}-${ch.label}`}
                          className={cn(
                            "inline-flex max-w-full items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
                            channelToneClass(ch.tone),
                          )}
                          title={ch.detail}
                        >
                          {ch.label}
                          {ch.detail ? (
                            <span className="ml-1 truncate font-normal opacity-80">· {ch.detail}</span>
                          ) : null}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                {canProbe ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busyAll || busyId === supplier.id}
                    onClick={() => {
                      setBusyId(supplier.id);
                      void probeOne(supplier.id)
                        .then(async (msg) => {
                          await refresh();
                          toast.success(msg);
                        })
                        .catch((error) => {
                          void refresh();
                          toast.error(error instanceof Error ? error.message : "Ошибка");
                        })
                        .finally(() => setBusyId(null));
                    }}
                  >
                    {busyId === supplier.id ? "…" : "Проверить"}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
