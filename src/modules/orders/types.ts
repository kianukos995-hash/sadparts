import type { Order, Client, PublicSettings, OrderStatus } from "@/lib/types";

export type OrdersTabType = "incoming" | "ready" | "drafts" | "posted" | "paid";

export interface OrdersTableProps {
  orders: Order[];
  clients: Client[];
  settings: PublicSettings;
  onOpen: (order: Order) => void;
  onDelete: (orderId: string, number: string) => void;
  onAccept?: (order: Order) => void;
  onReady?: (order: Order) => void;
  onIssue?: (order: Order) => void;
}

export const STATUS_CONFIG: Record<OrderStatus, { label: string; variant: "default" | "secondary" | "success" }> = {
  draft: { label: "Черновик", variant: "secondary" },
  assembled: { label: "Проведён", variant: "default" },
  sent: { label: "Отправлен", variant: "success" },
  processing: { label: "Обрабатывается", variant: "default" },
  commit: { label: "В работе", variant: "default" },
  "v-zakaze": { label: "В заказе", variant: "default" },
  "supplier-commit": { label: "У поставщика", variant: "default" },
  transit: { label: "В пути", variant: "default" },
  "supplier-accept": { label: "Отгружено поставщиком", variant: "default" },
  prishlo: { label: "Готов к выдаче", variant: "success" },
  vydano: { label: "Выдано", variant: "success" },
  otkaz: { label: "Отказ", variant: "secondary" },
  snyat: { label: "Снят", variant: "secondary" },
  vozvrat: { label: "Возврат", variant: "secondary" },
};
