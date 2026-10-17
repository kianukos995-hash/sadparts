import type { Order, Client, AppSettings } from "@/lib/types";

export interface CartTableProps {
  drafts: Order[];
  clients: Client[];
  settings: AppSettings;
  selectedId?: string;
  onOpen: (orderId: string) => void;
  onDelete: (orderId: string, orderNumber: string) => void;
}
