/**
 * Маппинг статусов поставщика → внутренний pipeline (аналог web_service_statuses в PS).
 * Кастомный `supplier.statusMap` перекрывает дефолты адаптера.
 */

import type { AdapterKind, OrderStatus, Supplier } from "@/lib/types";
import type { OrderPipelineCode } from "@/lib/order-status";
import { ORDER_PIPELINE_CODES, toPipelineCode } from "@/lib/order-status";

export type SupplierStatusMap = Partial<Record<string, OrderPipelineCode>>;

/** Нормализация ключа внешнего статуса для lookup. */
export function normalizeExternalStatus(raw: string | number | null | undefined): string {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Дефолты по адаптеру (эвристики + типичные коды из доков/демо). */
export const DEFAULT_STATUS_MAPS: Partial<Record<AdapterKind, SupplierStatusMap>> = {
  autoeuro: {
    "0": "processing",
    "1": "commit",
    "2": "v-zakaze",
    "3": "supplier-commit",
    "4": "transit",
    "5": "supplier-accept",
    "6": "prishlo",
    "7": "vydano",
    "8": "otkaz",
    "9": "snyat",
    "10": "vozvrat",
    new: "processing",
    processing: "processing",
    ordered: "v-zakaze",
    confirmed: "supplier-commit",
    shipped: "transit",
    delivered: "prishlo",
    issued: "vydano",
    cancelled: "otkaz",
    canceled: "otkaz",
    return: "vozvrat",
    "в обработке": "processing",
    "в работе": "commit",
    "в заказе": "v-zakaze",
    "размещено": "supplier-commit",
    "в пути": "transit",
    "отгружено": "supplier-accept",
    "готов к выдаче": "prishlo",
    "выдано": "vydano",
    отказ: "otkaz",
    снят: "snyat",
    возврат: "vozvrat",
  },
  rossko: {
    "1": "processing",
    "2": "v-zakaze",
    "3": "transit",
    "4": "prishlo",
    "5": "vydano",
    "6": "otkaz",
    new: "processing",
    ordered: "v-zakaze",
    delivery: "transit",
    arrived: "prishlo",
    issued: "vydano",
    refused: "otkaz",
    "в обработке": "processing",
    "в заказе": "v-zakaze",
    "в пути": "transit",
    "на складе": "prishlo",
    "выдано": "vydano",
    отказ: "otkaz",
  },
  abcp: {
    "0": "processing",
    "1": "v-zakaze",
    "2": "transit",
    "3": "prishlo",
    "4": "vydano",
    "5": "otkaz",
    new: "processing",
    ordered: "v-zakaze",
    inway: "transit",
    "in way": "transit",
    ready: "prishlo",
    issued: "vydano",
    canceled: "otkaz",
    cancelled: "otkaz",
  },
};

export function effectiveStatusMap(supplier: Pick<Supplier, "adapter" | "statusMap">): SupplierStatusMap {
  const base = DEFAULT_STATUS_MAPS[supplier.adapter] ?? {};
  const custom = supplier.statusMap ?? {};
  return { ...base, ...custom };
}

/**
 * Внешний код/название → наш pipeline.
 * Если уже наш код — пропускаем как есть. Иначе lookup, иначе `fallback`.
 */
export function mapSupplierStatus(
  supplier: Pick<Supplier, "adapter" | "statusMap">,
  external: string | number | null | undefined,
  fallback: OrderPipelineCode = "supplier-commit",
): OrderPipelineCode {
  const raw = String(external ?? "").trim();
  if (!raw) return fallback;
  if ((ORDER_PIPELINE_CODES as readonly string[]).includes(raw)) {
    return raw as OrderPipelineCode;
  }
  const key = normalizeExternalStatus(raw);
  const map = effectiveStatusMap(supplier);
  if (map[key]) return map[key]!;
  // частичное совпадение по подстроке (RU-лейблы)
  for (const [from, to] of Object.entries(map)) {
    if (!from || !to) continue;
    if (key.includes(from) || from.includes(key)) return to;
  }
  const pipeline = toPipelineCode(raw);
  return pipeline === "draft" ? fallback : pipeline;
}

export function mapToOrderStatus(
  supplier: Pick<Supplier, "adapter" | "statusMap">,
  external: string | number | null | undefined,
  fallback?: OrderPipelineCode,
): OrderStatus {
  return mapSupplierStatus(supplier, external, fallback);
}
