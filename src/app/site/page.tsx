"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { RoleGate } from "@/components/role-gate";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAvtoPrice } from "@/hooks/use-avtoprice";
import { DEFAULT_SITE, resolveSite } from "@/lib/site-config";
import { cn } from "@/lib/utils";
import type { SiteConfig } from "@/lib/types";

export default function SiteBuilderPage() {
  return (
    <RoleGate allow={["admin"]}>
      <SiteBuilderInner />
    </RoleGate>
  );
}

function SiteBuilderInner() {
  const { settings, organizations, refresh } = useAvtoPrice();
  const [draft, setDraft] = useState<SiteConfig>(DEFAULT_SITE);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDraft(resolveSite(settings as { site?: SiteConfig; sellerTitle: string; sellerAddress: string }));
  }, [settings]);

  async function save() {
    setBusy(true);
    try {
      const response = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ site: draft }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Не сохранить");
      toast.success("Витрина сохранена");
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Ошибка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Конструктор витрины</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Тестовый костяк: бренд и блоки. Чужие шаблоны Parts Soft не используем. Связь: клиент →
            проценка/корзина → заказы → отгрузки → выдача.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/v" className={cn(buttonVariants({ variant: "outline" }))} target="_blank">
            Превью /v
          </Link>
          <Button disabled={busy} onClick={() => void save()}>
            Сохранить
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Включение</CardTitle>
          <CardDescription>Пока выключено — `/v` покажет заглушку.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })}
            />
            Витрина включена
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="text-muted-foreground">Организация (опц.)</span>
            <select
              className="h-9 rounded-lg border bg-transparent px-3"
              value={draft.organizationId ?? ""}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  organizationId: event.target.value || undefined,
                })
              }
            >
              <option value="">Глобально</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Костяк</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ["brandName", "Бренд"],
              ["tagline", "Слоган"],
              ["phone", "Телефон"],
              ["email", "Email"],
              ["accent", "Акцент (hex)"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="grid gap-1.5">
              <Label>{label}</Label>
              <Input
                value={draft[key]}
                onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
              />
            </label>
          ))}
          <label className="grid gap-1.5 sm:col-span-2">
            <Label>Адрес</Label>
            <Input
              value={draft.address}
              onChange={(event) => setDraft({ ...draft, address: event.target.value })}
            />
          </label>
          <label className="grid gap-1.5 sm:col-span-2">
            <Label>Заголовок героя</Label>
            <Input
              value={draft.heroTitle}
              onChange={(event) => setDraft({ ...draft, heroTitle: event.target.value })}
            />
          </label>
          <label className="grid gap-1.5 sm:col-span-2">
            <Label>Текст героя</Label>
            <Textarea
              rows={2}
              value={draft.heroText}
              onChange={(event) => setDraft({ ...draft, heroText: event.target.value })}
            />
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Блоки на витрине</CardTitle>
          <CardDescription>Только наши экраны: проценка, корзина, заказы, гараж.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-4 text-sm">
          {(
            [
              ["showQuote", "Проценка"],
              ["showCart", "Корзина"],
              ["showOrders", "Заказы"],
              ["showGarage", "Гараж"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft[key]}
                onChange={(event) => setDraft({ ...draft, [key]: event.target.checked })}
              />
              {label}
            </label>
          ))}
        </CardContent>
      </Card>

      <Card style={{ borderColor: draft.accent }}>
        <CardHeader>
          <CardTitle style={{ color: draft.accent }}>{draft.brandName || "Бренд"}</CardTitle>
          <CardDescription>{draft.tagline}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm">
          <p className="text-lg font-semibold">{draft.heroTitle}</p>
          <p className="text-muted-foreground">{draft.heroText}</p>
          <p className="text-xs text-muted-foreground">
            {[draft.phone, draft.email, draft.address].filter(Boolean).join(" · ") || "контакты не заданы"}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
