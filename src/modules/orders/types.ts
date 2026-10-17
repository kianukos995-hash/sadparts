import type { Order, Client, AppSettings, OrderStatus } from "@/lib/types";

export type OrdersTabType = "drafts" | "posted" | "paid";

export interface OrdersTableProps {
  orders: Order[];
  clients: Client[];
  settings: AppSettings;
  onOpen: (order: Order) => void;
  onDelete: (orderId: string, number: string) => void;
}

export const STATUS_CONFIG: Record<OrderStatus, { label: string; variant: "default" | "secondary" | "success" }> = {
  draft: { label: "Черновик", variant: "secondary" },
  assembled: { label: "Проведён", variant: "default" },
  sent: { label: "Отправлен", variant: "success" },
};
