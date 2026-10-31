"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Plus, ShoppingBag } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { OrderEditor } from "@/components/order-editor";
import { OrderActionsSidebar } from "@/components/order-actions";
import { RosskoCheckout } from "@/components/rossko-checkout";
import { useAvtoPrice } from "@/hooks/use-avtoprice";
import { useAuth } from "@/hooks/use-auth";
import { emptyDraft } from "@/lib/order";
import { cn } from "@/lib/utils";
import { CartTable } from "@/modules/cart/components/CartTable";

function CartPageInner() {
  const router = useRouter();
  const params = useSearchParams();
  const {
    ready,
    clients,
    drafts,
    draft,
    orders,
    setActiveDraftId,
    settings,
    upsertOrder,
    removeOrder,
  } = useAvtoPrice();
  const { user } = useAuth();

  const selectedId = params.get("id") || draft?.id || "";
  const selected = drafts.find((item) => item.id === selectedId) ?? draft;

  useEffect(() => {
    const id = params.get("id");
    if (id && drafts.some((item) => item.id === id)) setActiveDraftId(id);
  }, [params, drafts, setActiveDraftId]);

  if (!ready) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <p className="text-sm font-medium text-muted-foreground animate-pulse">Загрузка корзины…</p>
      </div>
    );
  }

  const handleCreateDraft = () => {
    const created = emptyDraft(
      orders,
      clients,
      settings.markupPercent,
      selected?.clientId || user?.clientId,
      { organizationId: user?.organizationId, createdByUserId: user?.id },
    );
    void upsertOrder(created).then(() => {
      setActiveDraftId(created.id);
      router.push(`/cart?id=${created.id}`);
      toast.success(`Черновик ${created.number} создан`);
    });
  };

  const handleOpen = (id: string) => {
    setActiveDraftId(id);
    router.push(`/cart?id=${id}`);
  };

  const handleDelete = (id: string, number: string) => {
    if (confirm(`Удалить черновик ${number}?`)) {
      void removeOrder(id).then(() => toast.success(`Черновик ${number} удалён`));
    }
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <ShoppingBag className="size-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-3xl font-extrabold tracking-tight">Корзины клиентов</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Активные черновики заказов. У каждого клиента — своя корзина.
            </p>
          </div>
        </div>
        <Button onClick={handleCreateDraft} className="shadow-sm">
          <Plus className="mr-1.5 size-4" />
          Новая корзина
        </Button>
      </div>

      {drafts.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border/80 bg-card/40 py-20 text-center shadow-xs">
          <p className="text-sm font-medium text-foreground">В корзине пока пусто</p>
          <p className="max-w-xs text-xs text-muted-foreground">
            Перейдите в проценку, подберите запчасти и добавьте их в заказ для нужного клиента.
          </p>
          <Link href="/quote" className={cn(buttonVariants({ variant: "secondary" }), "mt-2")}>
            Перейти к проценке
          </Link>
        </div>
      ) : (
        <CartTable
          drafts={drafts}
          clients={clients}
          settings={settings}
          selectedId={selectedId}
          onOpen={handleOpen}
          onDelete={handleDelete}
        />
      )}

      {selected ? (
        <div className="mt-4 grid w-full min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_13.5rem]">
          <div className="grid min-w-0 gap-6">
            <div className="min-w-0 overflow-visible rounded-2xl border border-border bg-card p-1 shadow-xs">
              <OrderEditor
                order={selected}
                listHref="/cart"
                onAssembled={(next) => router.push(`/orders/${next.id}`)}
                onDeleted={() => router.push("/cart")}
              />
            </div>
            <div className="min-w-0 rounded-2xl border border-border bg-card shadow-xs">
              <RosskoCheckout order={selected} />
            </div>
          </div>
          <div className="min-w-0 xl:sticky xl:top-6">
            <OrderActionsSidebar
              order={selected}
              onPosted={(next) => router.push(`/orders/${next.id}`)}
              onSaved={(next) => router.push(`/cart?id=${next.id}`)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function CartPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[40vh] items-center justify-center"><p className="text-sm text-muted-foreground animate-pulse">Загрузка…</p></div>}>
      <CartPageInner />
    </Suspense>
  );
}
