"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { MapPin, Plus, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RoleGate } from "@/components/role-gate";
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
import { cn } from "@/lib/utils";
import type { ClientAddress } from "@/lib/types";

export default function AddressesPage() {
  return (
    <RoleGate allow={["client", "guest", "admin", "organization", "manager"]}>
      <AddressesInner />
    </RoleGate>
  );
}

function AddressesInner() {
  const { user } = useAuth();
  const { ready, clients, upsertClient } = useAvtoPrice();
  const client = clients.find((item) => item.id === user?.clientId);
  const [draft, setDraft] = useState<ClientAddress | null>(null);
  const list = useMemo(() => addressesOf(client), [client]);

  if (!ready) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <p className="text-sm text-muted-foreground animate-pulse">Загрузка адресов…</p>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="mx-auto flex max-w-lg flex-col gap-3 py-10">
        <p className="text-sm text-muted-foreground">
          Адреса привязаны к карточке клиента. Войдите по ключу организации.
        </p>
        <Link href="/login" className={cn(buttonVariants())}>
          Войти
        </Link>
      </div>
    );
  }

  async function save(address: ClientAddress) {
    if (!address.title.trim() && !address.street?.trim()) {
      toast.error("Укажите название или улицу");
      return;
    }
    const next = upsertAddress(client!, {
      ...address,
      title: address.title.trim() || formatAddress(address) || "Адрес",
      city: address.city?.trim(),
      street: address.street?.trim(),
      house: address.house?.trim(),
      office: address.office?.trim(),
      comment: address.comment?.trim(),
      default: address.default || list.length === 0,
    });
    await upsertClient(next);
    setDraft(null);
    toast.success("Адрес сохранён");
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border/80 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Адреса доставки</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Книга адресов для самовывоза и доставки.
          </p>
        </div>
        <Button
          onClick={() => setDraft({ ...emptyAddress(), default: list.length === 0 })}
        >
          <Plus className="mr-1.5 size-4" />
          Добавить
        </Button>
      </div>

      {draft ? (
        <Card>
          <CardHeader>
            <CardTitle>Адрес</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 sm:col-span-2">
              <Label>Название</Label>
              <Input
                value={draft.title}
                onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                placeholder="Офис / склад / дом"
              />
            </label>
            <label className="grid gap-1.5">
              <Label>Город</Label>
              <Input
                value={draft.city ?? ""}
                onChange={(event) => setDraft({ ...draft, city: event.target.value })}
              />
            </label>
            <label className="grid gap-1.5">
              <Label>Улица</Label>
              <Input
                value={draft.street ?? ""}
                onChange={(event) => setDraft({ ...draft, street: event.target.value })}
              />
            </label>
            <label className="grid gap-1.5">
              <Label>Дом</Label>
              <Input
                value={draft.house ?? ""}
                onChange={(event) => setDraft({ ...draft, house: event.target.value })}
              />
            </label>
            <label className="grid gap-1.5">
              <Label>Офис / кв.</Label>
              <Input
                value={draft.office ?? ""}
                onChange={(event) => setDraft({ ...draft, office: event.target.value })}
              />
            </label>
            <label className="grid gap-1.5 sm:col-span-2">
              <Label>Комментарий</Label>
              <Input
                value={draft.comment ?? ""}
                onChange={(event) => setDraft({ ...draft, comment: event.target.value })}
              />
            </label>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button onClick={() => void save(draft)}>Сохранить</Button>
              <Button variant="outline" onClick={() => setDraft(null)}>
                Отмена
              </Button>
              <label className="ml-auto flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(draft.default)}
                  onChange={(event) => setDraft({ ...draft, default: event.target.checked })}
                />
                По умолчанию
              </label>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-3">
        {list.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
            Адресов пока нет.
          </p>
        ) : (
          list.map((address) => (
            <div
              key={address.id}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4",
                address.default && "border-primary/40 bg-primary/5",
              )}
            >
              <span className="flex size-10 items-center justify-center rounded-lg bg-muted">
                <MapPin className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {address.title}
                  {address.default ? (
                    <span className="ml-2 text-xs font-medium text-primary">по умолчанию</span>
                  ) : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatAddress(address) || "—"}
                  {address.comment ? ` · ${address.comment}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {!address.default ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void upsertClient(withDefaultAddress(client, address.id)).then(() =>
                        toast.success("Адрес по умолчанию обновлён"),
                      )
                    }
                  >
                    По умолчанию
                  </Button>
                ) : null}
                <Button size="sm" variant="outline" onClick={() => setDraft(address)}>
                  Изменить
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  onClick={() =>
                    void upsertClient(removeAddress(client, address.id)).then(() =>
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
    </div>
  );
}
