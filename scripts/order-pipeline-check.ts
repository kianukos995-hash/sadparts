/**
 * Проверка пайплайна статусов заказа: submit → accept → ship → ready → issue + stamp lines.
 */
import {
  stampLineStatuses,
  STATUS_AFTER_ADMIN_ACCEPT,
  STATUS_AFTER_CLIENT_SUBMIT,
  STATUS_ISSUED,
  STATUS_READY_FOR_PICKUP,
  STATUS_SHIPPED,
  lineMatchesFilter,
  resolveLineStatus,
} from "../src/lib/order-status";
import { mapSupplierStatus, effectiveStatusMap } from "../src/lib/supplier-status-map";
import { resolveSite, DEFAULT_SITE } from "../src/lib/site-config";
import { clientOrderKpis } from "../src/lib/client-card";
import type { Client, Order, OrderLine } from "../src/lib/types";
import { DEFAULT_PRICE_BANDS } from "../src/lib/price-bands";

function assert(ok: unknown, message: string) {
  if (!ok) throw new Error(message);
}

function line(partial: Partial<OrderLine> & Pick<OrderLine, "id" | "sku">): OrderLine {
  return {
    id: partial.id,
    offerId: "o1",
    supplierId: "s1",
    sku: partial.sku,
    brand: "B",
    name: "n",
    oem: "",
    qty: 1,
    buyPrice: 100,
    currency: "RUB",
    deliveryDays: 1,
    warehouse: "",
    status: partial.status,
    statusLog: partial.statusLog,
  };
}

function main() {
  const lines = [line({ id: "l1", sku: "A" }), line({ id: "l2", sku: "B" })];
  const stamped = stampLineStatuses(lines, "all", STATUS_AFTER_CLIENT_SUBMIT, {
    userId: "u1",
    note: "submit",
  });
  assert(
    stamped.every((item) => item.status === STATUS_AFTER_CLIENT_SUBMIT),
    "submit stamps lines",
  );
  assert(stamped[0].statusLog?.length === 1, "log entry");

  const accepted = stampLineStatuses(stamped, ["l1"], STATUS_AFTER_ADMIN_ACCEPT, {
    note: "accept",
  });
  assert(accepted[0].status === STATUS_AFTER_ADMIN_ACCEPT, "accept l1");
  assert(accepted[1].status === STATUS_AFTER_CLIENT_SUBMIT, "l2 unchanged");

  const shipped = stampLineStatuses(accepted, "all", STATUS_SHIPPED, { note: "ship" });
  assert(shipped.every((item) => item.status === STATUS_SHIPPED), "ship");

  const ready = stampLineStatuses(shipped, "all", STATUS_READY_FOR_PICKUP, { note: "ready" });
  const issued = stampLineStatuses(ready, "all", STATUS_ISSUED, { note: "issue" });
  assert(issued.every((item) => item.status === STATUS_ISSUED), "issue");

  assert(resolveLineStatus(undefined, "processing") === "processing", "resolve fallback");
  assert(lineMatchesFilter("prishlo", "commit", "ready"), "filter ready");
  assert(!lineMatchesFilter("vydano", "vydano", "ready"), "filter ready excludes vydano");

  const mapped = mapSupplierStatus({ adapter: "autoeuro", statusMap: { x: "transit" } }, "x");
  assert(mapped === "transit", "custom statusMap");
  assert(effectiveStatusMap({ adapter: "rossko" })["в пути"] === "transit", "rossko default");

  const site = resolveSite({
    site: { ...DEFAULT_SITE, enabled: true, brandName: "Test" },
    sellerTitle: "Seller",
    sellerAddress: "Addr",
  });
  assert(site.enabled && site.brandName === "Test", "site resolve");

  const client: Client = {
    id: "c1",
    name: "Клиент",
    phone: "",
    inn: "",
    discountPercent: 0,
    notes: "",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  const order: Order = {
    id: "o1",
    number: "ЗК-0001",
    status: STATUS_AFTER_CLIENT_SUBMIT,
    clientId: "c1",
    markupPercent: 18,
    comment: "",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    lines: issued,
  };
  const kpis = clientOrderKpis([order], client, DEFAULT_PRICE_BANDS, 18);
  assert(kpis.incoming === 1, "kpi incoming");

  console.log("order-pipeline-check ok", {
    statuses: [
      STATUS_AFTER_CLIENT_SUBMIT,
      STATUS_AFTER_ADMIN_ACCEPT,
      STATUS_SHIPPED,
      STATUS_READY_FOR_PICKUP,
      STATUS_ISSUED,
    ],
    site: site.brandName,
    kpiIncoming: kpis.incoming,
  });
}

main();
