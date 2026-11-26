/**
 * Статусы заказа по модели Parts Soft (order_status_type.code).
 * См. parts-soft-recon/SUPPLIER_API_CODES.md
 *
 * Legacy SadParts: draft / assembled / sent — остаются для совместимости данных.
 */

export const ORDER_PIPELINE_CODES = [
  "processing",
  "commit",
  "v-zakaze",
  "supplier-commit",
  "transit",
  "supplier-accept",
  "prishlo",
  "vydano",
  "otkaz",
  "snyat",
  "vozvrat",
] as const;

export type OrderPipelineCode = (typeof ORDER_PIPELINE_CODES)[number];

/** Полный статус заказа в store (legacy + pipeline). */
export type OrderStatusCode = "draft" | "assembled" | "sent" | OrderPipelineCode;

export const ORDER_STATUS_LABELS: Record<OrderStatusCode, string> = {
  draft: "Черновик",
  assembled: "Проведён",
  sent: "Отправлен",
  processing: "Обрабатывается",
  commit: "В работе",
  "v-zakaze": "В заказе",
  "supplier-commit": "Размещено у поставщика",
  transit: "В пути",
  "supplier-accept": "Отгружено поставщиком",
  prishlo: "Готов к выдаче",
  vydano: "Выдано",
  otkaz: "Отказ",
  snyat: "Снят",
  vozvrat: "Возврат",
};

/** Порядок после отправки поставщику (доки PS). */
export const SUPPLIER_FLOW: OrderPipelineCode[] = [
  "v-zakaze",
  "transit",
  "supplier-accept",
];

const POSTED: ReadonlySet<string> = new Set([
  "assembled",
  "sent",
  ...ORDER_PIPELINE_CODES,
]);

const TERMINAL: ReadonlySet<string> = new Set(["vydano", "otkaz", "snyat", "vozvrat"]);

export function isDraftStatus(status: string) {
  return status === "draft";
}

export function isPostedStatus(status: string) {
  return POSTED.has(status);
}

export function isTerminalStatus(status: string) {
  return TERMINAL.has(status);
}

export function orderStatusLabel(status: string) {
  return ORDER_STATUS_LABELS[status as OrderStatusCode] ?? status;
}

/**
 * Legacy → pipeline при новой логике:
 * assembled ≈ processing (принят), sent ≈ v-zakaze (ушёл в закупку/клиенту уведомлён).
 */
export function toPipelineCode(status: string): OrderPipelineCode | "draft" {
  if (status === "draft") return "draft";
  if (status === "assembled") return "processing";
  if (status === "sent") return "v-zakaze";
  if ((ORDER_PIPELINE_CODES as readonly string[]).includes(status)) {
    return status as OrderPipelineCode;
  }
  return "processing";
}

/** Статус после оформления корзины клиентом/гостем → админу. */
export const STATUS_AFTER_CLIENT_SUBMIT: OrderPipelineCode = "processing";

/** Статус после уведомления админа / проведения. */
export const STATUS_AFTER_ADMIN_ACCEPT: OrderPipelineCode = "commit";
