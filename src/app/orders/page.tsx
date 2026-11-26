"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAvtoPrice } from "@/hooks/use-avtoprice";
import { useAuth } from "@/hooks/use-auth";
import { emptyDraft } from "@/lib/order";
import { isDraftStatus, isPostedStatus } from "@/lib/order-status";
import { OrdersTable } from "@/modules/orders/components/OrdersTable";
import type { OrdersTabType } from "@/modules/orders/types";

export default function OrdersPage() {
  const router = useRouter();
  const { ready, clients, orders, settings, upsertOrder, removeOrder } = useAvtoPrice();
  const { user } = useAuth();
  const [tab, setTab] = useState<OrdersTabType>("posted");

  const groups = useMemo(() => {
    const drafts = orders.filter((order) => isDraftStatus(order.status));
    const posted = orders.filter((order) => isPostedStatus(order.status));
    const paid = orders.filter((order) => (order.paidAmount ?? 0) > 0);
    return { drafts, posted, paid };
  }, [orders]);

  if (!ready) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <p className="text-sm font-medium text-muted-foreground animate-pulse">Загрузка заказов…</p>
      </div>
    );
  }

  const handleOpen = (order: { id: string; status: string }) => {
    const href = order.status === "draft" ? `/cart?id=${order.id}` : `/orders/${order.id}`;
    router.push(href);
  };

  const handleDelete = (orderId: string, orderNumber: string) => {
    if (confirm(`Удалить заказ ${orderNumber}?`)) {
      void removeOrder(orderId).then(() => toast.success(`Заказ ${orderNumber} удалён`));
    }
  };

  const handleCreateDraft = () => {
    const created = emptyDraft(
      orders,
      clients,
      settings.markupPercent,
      user?.clientId,
      { organizationId: user?.organizationId, createdByUserId: user?.id },
    );
    void upsertOrder(created).then(() => {
      toast.success(`Черновик ${created.number} создан`);
      router.push(`/cart?id=${created.id}`);
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-border/80 pb-5">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground">Заказы клиентов</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Единый реестр заказов: черновики в корзине, собранные и подтверждённые позиции, оплаченные поставки.
          </p>
        </div>
        <Button onClick={handleCreateDraft} className="shadow-sm">
          <Plus className="mr-1.5 size-4" />
          Создать черновик
        </Button>
      </div>

      <Tabs value={tab} onValueChange={(value) => setTab((value as OrdersTabType) || "posted")} className="w-full">
        <TabsList className="w-full max-w-full justify-start border-b border-border/80 bg-transparent p-0 gap-2">
          <TabsTrigger
            value="posted"
            className="data-[state=active]:border-primary data-[state=active]:text-primary rounded-none border-b-2 border-transparent bg-transparent px-4 py-2.5 font-semibold text-sm shadow-none hover:bg-muted/30"
          >
            Проведённые ({groups.posted.length})
          </TabsTrigger>
          <TabsTrigger
            value="drafts"
            className="data-[state=active]:border-primary data-[state=active]:text-primary rounded-none border-b-2 border-transparent bg-transparent px-4 py-2.5 font-semibold text-sm shadow-none hover:bg-muted/30"
          >
            Черновики ({groups.drafts.length})
          </TabsTrigger>
          <TabsTrigger
            value="paid"
            className="data-[state=active]:border-primary data-[state=active]:text-primary rounded-none border-b-2 border-transparent bg-transparent px-4 py-2.5 font-semibold text-sm shadow-none hover:bg-muted/30"
          >
            Оплаченные ({groups.paid.length})
          </TabsTrigger>
        </TabsList>
        <div className="mt-6">
          <TabsContent value="posted" className="m-0">
            <OrdersTable
              orders={groups.posted}
              clients={clients}
              settings={settings}
              onOpen={handleOpen}
              onDelete={handleDelete}
            />
          </TabsContent>
          <TabsContent value="drafts" className="m-0">
            <OrdersTable
              orders={groups.drafts}
              clients={clients}
              settings={settings}
              onOpen={handleOpen}
              onDelete={handleDelete}
            />
          </TabsContent>
          <TabsContent value="paid" className="m-0">
            <OrdersTable
              orders={groups.paid}
              clients={clients}
              settings={settings}
              onOpen={handleOpen}
              onDelete={handleDelete}
            />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
