"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAvtoPrice } from "@/hooks/use-avtoprice";
import type { Order } from "@/lib/types";

export function RosskoCheckout({ order }: { order: Order }) {
  const { suppliers, clients, refresh } = useAvtoPrice();
  const supplier = suppliers.find((item) => item.adapter === "rossko" || item.code === "ROSSKO");
  const lines = order.lines.filter((line) => line.supplierId === supplier?.id);
  const client = clients.find((item) => item.id === order.clientId);
  const [deliveryId, setDeliveryId] = useState(supplier?.rosskoDeliveryId ?? "");
  const [addressId, setAddressId] = useState(supplier?.rosskoAddressId ?? "");
  const [paymentId, setPaymentId] = useState("1");
  const [deliveries, setDeliveries] = useState<{ id: string; name: string }[]>([]);
  const [payments, setPayments] = useState<{ id: number; name: string }[]>([]);
  const [addresses, setAddresses] = useState<
    { id: number; city: string; street: string; house: string; office: string; deliveryIds: string[] }[]
  >([]);
  const [busy, setBusy] = useState(false);
  const [extra, setExtra] = useState("");

  if (!supplier || lines.length === 0) return null;
  const rossko = supplier;

  async function post(action: string, payload: Record<string, unknown> = {}) {
    const response = await fetch("/api/rossko", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, supplierId: rossko.id, ...payload }),
    });
    const data = (await response.json()) as Record<string, unknown> & { error?: string };
    if (!response.ok) throw new Error(data.error || `Росско ${action} не удался`);
    return data;
  }

  async function loadDetails() {
    setBusy(true);
    try {
      const data = (await post("details")) as {
        details?: {
          deliveries: { id: string; name: string }[];
          payments: { id: number; name: string }[];
          addresses: {
            id: number;
            city: string;
            street: string;
            house: string;
            office: string;
            deliveryIds: string[];
          }[];
          message?: string;
        };
        supplier?: { rosskoDeliveryId?: string; rosskoAddressId?: string };
      };
      setDeliveries(data.details?.deliveries ?? []);
      setPayments(data.details?.payments ?? []);
      setAddresses(data.details?.addresses ?? []);
      setDeliveryId(data.supplier?.rosskoDeliveryId || data.details?.deliveries[0]?.id || "");
      setAddressId(
        data.supplier?.rosskoAddressId ||
          (data.details?.addresses[0] ? String(data.details.addresses[0].id) : ""),
      );
      if (data.details?.message) setExtra(data.details.message);
      toast.success("GetCheckoutDetails: доставка/оплата/адреса получены");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Ошибка");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    setBusy(true);
    try {
      const data = (await post("checkout", {
        orderId: order.id,
        deliveryId,
        addressId: addressId || undefined,
        paymentId: Number(paymentId),
        contactName: client?.name || "Менеджер",
        contactPhone: client?.phone || "+7",
        comment: order.comment,
        deliveryParts: true,
      })) as {
        result?: { success: boolean; message?: string; orderIds: string[]; errors: { message: string }[] };
      };
      await refresh();
      if (data.result?.success) {
        toast.success(`GetCheckout: заказ ${data.result.orderIds.join(", ")}`);
      } else {
        toast.error(data.result?.message || data.result?.errors.map((item) => item.message).join("; "));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Ошибка");
    } finally {
      setBusy(false);
    }
  }

  async function loadOrders() {
    setBusy(true);
    try {
      const data = (await post("orders", {
        orderIds: order.externalIds ?? [],
      })) as { orders?: { id: string; paymentStatus: string; totalPrice: string }[]; message?: string };
      const rows = data.orders ?? [];
      setExtra(
        rows.length
          ? rows.map((item) => `#${item.id} ${item.paymentStatus} ${item.totalPrice}`).join("\n")
          : data.message || "GetOrders: пусто",
      );
      const sync = await fetch(`/api/orders/${order.id}/sync-statuses`, { method: "POST" });
      const syncData = (await sync.json().catch(() => ({}))) as { updated?: number };
      await refresh();
      toast.success(
        syncData.updated
          ? `GetOrders: ${rows.length}, обновлено позиций: ${syncData.updated}`
          : `GetOrders: ${rows.length}`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Ошибка");
    } finally {
      setBusy(false);
    }
  }

  async function loadWaves() {
    setBusy(true);
    try {
      const date = new Date().toISOString().slice(0, 10);
      const data = (await post("delivery-details", { date, addressId: addressId || undefined })) as {
        deliveries?: { id: string; name: string; waves: { deliveryStart: string; deliveryEnd: string; timeLimit: string }[] }[];
        message?: string;
      };
      const rows = data.deliveries ?? [];
      setExtra(
        rows.length
          ? rows
              .map(
                (d) =>
                  `${d.name} (${d.id})\n` +
                  d.waves
                    .map((w) => `  ${w.deliveryStart} → ${w.deliveryEnd} lim ${w.timeLimit}`)
                    .join("\n"),
              )
              .join("\n")
          : data.message || "GetDeliveryDetails: пусто",
      );
      toast.success(`GetDeliveryDetails: ${rows.length} типов`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Ошибка");
    } finally {
      setBusy(false);
    }
  }

  async function loadSettlements() {
    setBusy(true);
    try {
      const data = (await post("settlements")) as {
        info?: { balance: string; type: string; currency: string };
        message?: string;
      };
      setExtra(
        data.info
          ? `GetSettlements: баланс ${data.info.balance} ${data.info.currency} (${data.info.type})`
          : data.message || "GetSettlements: пусто",
      );
      toast.success("GetSettlements ok");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Ошибка");
    } finally {
      setBusy(false);
    }
  }

  async function loadBroken() {
    setBusy(true);
    try {
      const data = (await post("broken-wave")) as {
        waves?: { guid: string; address: string; from: string; to: string }[];
        message?: string;
      };
      const rows = data.waves ?? [];
      setExtra(
        rows.length
          ? rows.map((w) => `${w.guid} · ${w.address} ${w.from}-${w.to}`).join("\n")
          : data.message || "GetBrokenWave: нет заблокированных волн",
      );
      toast.success(`GetBrokenWave: ${rows.length}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Ошибка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3 rounded-lg border p-3">
      <p className="text-sm font-medium">Росско API v2.1 · все SOAP-команды</p>
      <p className="text-xs text-muted-foreground">
        {lines.length} поз. Документация: api.rossko.ru — GetCheckoutDetails → GetSearch/GetCheckout →
        GetOrders / GetDeliveryDetails / GetSettlements / GetBrokenWave.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1.5 text-sm">
          <Label>Доставка (delivery_id)</Label>
          <select
            className="h-9 rounded-lg border bg-transparent px-3 text-sm"
            value={deliveryId}
            onChange={(event) => setDeliveryId(event.target.value)}
          >
            {deliveries.length === 0 ? (
              <option value={deliveryId}>{deliveryId || "загрузить список"}</option>
            ) : null}
            {deliveries.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          <Label>Адрес (address_id)</Label>
          <select
            className="h-9 rounded-lg border bg-transparent px-3 text-sm"
            value={addressId}
            onChange={(event) => setAddressId(event.target.value)}
          >
            <option value="">не нужен для самовывоза</option>
            {addresses.map((item) => (
              <option key={item.id} value={String(item.id)}>
                {[item.city, item.street, item.house, item.office].filter(Boolean).join(", ") || item.id}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          <Label>Оплата (payment_id)</Label>
          <select
            className="h-9 rounded-lg border bg-transparent px-3 text-sm"
            value={paymentId}
            onChange={(event) => setPaymentId(event.target.value)}
          >
            {payments.length === 0 ? <option value="1">Безналичный</option> : null}
            {payments.map((item) => (
              <option key={item.id} value={String(item.id)}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy} onClick={() => void loadDetails()}>
          GetCheckoutDetails
        </Button>
        <Button disabled={busy || lines.length === 0} onClick={() => void send()}>
          GetCheckout
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => void loadOrders()}>
          GetOrders
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => void loadWaves()}>
          GetDeliveryDetails
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => void loadSettlements()}>
          GetSettlements
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => void loadBroken()}>
          GetBrokenWave
        </Button>
      </div>
      {order.externalIds?.length ? (
        <p className="text-xs text-muted-foreground">Номера Росско: {order.externalIds.join(", ")}</p>
      ) : null}
      {extra ? (
        <pre className="max-h-40 overflow-auto rounded-md bg-muted/50 p-2 text-xs whitespace-pre-wrap">
          {extra}
        </pre>
      ) : null}
    </div>
  );
}
