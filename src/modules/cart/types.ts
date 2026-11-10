import type { Order, Client, PublicSettings } from "@/lib/types";

export interface CartTableProps {
  drafts: Order[];
  clients: Client[];
  settings: PublicSettings;
  selectedId?: string;
  onOpen: (orderId: string) => void;
  onDelete: (orderId: string, orderNumber: string) => void;
}
