/**
 * Карта WebService::* (Parts Soft) → adapter SadParts.
 * Источник: parts-soft-recon/RECON/web-services-inventory.json
 */

import type { AdapterKind } from "@/lib/types";

export type PartsSoftWebServiceClass =
  | "AutoEuro"
  | "RosskoWS"
  | "BergWS"
  | "GeneralAbcp"
  | "AbcpTheSklad"
  | "Voshod"
  | "IxoraEmexWS"
  | "PartsSoft"
  | "AbsAutoV2"
  | "AutoTrast"
  | "AvdMotors"
  | "Carreta"
  | "Froza"
  | "MikadoParts"
  | "NipponMotors"
  | "AllAutoParts"
  | "Tradesoft"
  | "AutoToWs"
  | "Arkoni"
  | "EuroautoWsNew"
  | "Optipart"
  | string;

/** Класс PS → наш adapter (null = пока только файл/generic). */
export const PARTSSOFT_TO_SADPARTS: Record<string, AdapterKind | null> = {
  AutoEuro: "autoeuro",
  RosskoWS: "rossko",
  BergWS: "berg",
  GeneralAbcp: "abcp",
  AbcpTheSklad: "abcp",
  Voshod: "abcp",
  IxoraEmexWS: "ixora",
  PartsSoft: null,
  AbsAutoV2: null,
  AutoTrast: null,
  AvdMotors: null,
  Carreta: null,
  Froza: null,
  MikadoParts: null,
  NipponMotors: null,
  AllAutoParts: null,
  Tradesoft: null,
  AutoToWs: null,
  Arkoni: null,
  EuroautoWsNew: null,
  Optipart: null,
};

/** Методы отправки/поиска по adapter (для UI и probe). */
export const ADAPTER_ORDER_METHODS: Partial<
  Record<AdapterKind, { search: string[]; order: string[]; statuses: string[] }>
> = {
  autoeuro: {
    search: ["search_brands", "search_items"],
    order: ["create_order"],
    statuses: ["get_statuses", "get_orders"],
  },
  rossko: {
    search: ["GetSearch"],
    order: ["GetCheckout"],
    statuses: ["GetOrders"],
  },
  berg: {
    search: ["ordering/get_stock.json"],
    order: [],
    statuses: [],
  },
  abcp: {
    search: ["/search/brands/", "/search/articles/"],
    order: ["ABCP Orders V2 (нужен отдельный host, не public search)"],
    statuses: ["через statusMap + Orders V2 host"],
  },
  ixora: {
    search: ["live search"],
    order: [],
    statuses: [],
  },
  forum: {
    search: ["live search"],
    order: [],
    statuses: [],
  },
  shate: {
    search: ["/api/v1/articles/search", "/api/v1/prices/search"],
    order: [],
    statuses: [],
  },
};

export function sadpartsAdapterForPartsSoft(klass: string): AdapterKind | null {
  return PARTSSOFT_TO_SADPARTS[klass] ?? null;
}
