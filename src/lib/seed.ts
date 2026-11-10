import { DEMO_KEYS, EXAMPLE_ORG_ID, ROSSKO_API_BASE, STORE_VERSION } from "@/lib/constants";
import { plusAliasFor } from "@/lib/price-mailbox";
import { mergeCrosses } from "@/lib/cross-catalog";
import { offerKey } from "@/lib/format";
import { buildDemoWarehouseOffers } from "@/lib/demo-warehouses";
import { CORE_PARTS, partPrice, partStock } from "@/lib/mock-parts";
import type { Client, ColumnMap, Offer, Organization, StoreSnapshot, Supplier } from "@/lib/types";
import { DEFAULT_COLUMN_MAP } from "@/lib/types";

const AUTOPITER_MAP: ColumnMap = {
  sku: "article",
  brand: "producer",
  name: "title",
  oem: "analog",
  category: "group",
  price: "cost",
  currency: "currency",
  stock: "qty",
  warehouse: "stockName",
  multiplicity: "pack",
  deliveryDays: "delivery",
};

const EXIST_MAP: ColumnMap = {
  sku: "Артикул",
  brand: "Бренд",
  name: "Наименование",
  oem: "OEM",
  category: "Категория",
  price: "Цена",
  currency: "Валюта",
  stock: "Остаток",
  warehouse: "Склад",
  multiplicity: "Кратность",
  deliveryDays: "Срок",
};

function isoHoursAgo(hours: number) {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

export const DEFAULT_CLIENTS: Client[] = [];

export const DEFAULT_ORGANIZATIONS: Organization[] = [];

export function createDemoSuppliers(): Supplier[] {
  const createdAt = isoHoursAgo(72);
  return [
    {
      id: "sup-rossko",
      name: "Росско",
      code: "ROSSKO",
      source: "api",
      adapter: "rossko",
      demoSlug: "rossko",
      apiUrl: ROSSKO_API_BASE,
      apiKey: DEMO_KEYS.rossko,
      apiKey2: DEMO_KEYS.rossko2,
      authMode: "header",
      authHeaderName: "X-Api-Key",
      authQueryParam: "apikey",
      itemsPath: "items",
      columnMap: { ...DEFAULT_COLUMN_MAP },
      notes:
        "SOAP v2.1 https://api.rossko.ru: GetSearch, GetCheckoutDetails, GetCheckout, GetOrders, GetDeliveryDetails, GetSettlements, GetBrokenWave. KEY1+KEY2 из ЛК. HTTPS. Прайс ZIP/CSV — в файловый каталог.",
      active: true,
      createdAt,
      deliveryDaysMoscow: 1,
      deliveryNote: "Склад Подольск. До Москвы обычно на следующий рабочий день.",
      lastSyncAt: isoHoursAgo(6),
      lastSyncStatus: "ok",
      lastSyncCount: 0,
      ownerRole: "admin",
      lockedByAdmin: true,
      sharedWithOrgIds: [EXAMPLE_ORG_ID],
      presetId: "rossko",
      logoUrl: "/suppliers/rossko.png",
      emailAlias: plusAliasFor("rossko"),
      apiKind: "rossko-soap",
    },
    {
      id: "sup-autopiter",
      name: "Автопитер",
      code: "APITER",
      source: "api",
      adapter: "demo",
      demoSlug: "autopiter",
      apiUrl: "/api/mock-suppliers/autopiter",
      apiKey: DEMO_KEYS.autopiter,
      apiKey2: "",
      authMode: "bearer",
      authHeaderName: "Authorization",
      authQueryParam: "token",
      itemsPath: "data.products",
      columnMap: AUTOPITER_MAP,
      notes: "Только для unit-тестов. Не live: /api/mock-suppliers пустой (410).",
      active: true,
      createdAt,
      deliveryDaysMoscow: 2,
      deliveryNote: "Склад СПб. До Москвы 1–2 дня, экспресс — ночь.",
      lastSyncAt: isoHoursAgo(14),
      lastSyncStatus: "ok",
      lastSyncCount: 0,
      ownerRole: "admin",
      lockedByAdmin: true,
      sharedWithOrgIds: [EXAMPLE_ORG_ID],
      presetId: "autopiter",
      logoUrl: "/suppliers/autopiter.png",
      emailAlias: plusAliasFor("apiter"),
      apiKind: "bearer",
    },
    {
      id: "sup-exist",
      name: "Exist Wholesale",
      code: "EXIST",
      source: "api",
      adapter: "demo",
      demoSlug: "exist",
      apiUrl: "/api/mock-suppliers/exist",
      apiKey: DEMO_KEYS.exist,
      apiKey2: "",
      authMode: "query",
      authHeaderName: "X-Api-Key",
      authQueryParam: "key",
      itemsPath: "",
      columnMap: EXIST_MAP,
      notes: "Только для unit-тестов. Не live: /api/mock-suppliers пустой (410).",
      active: true,
      createdAt,
      deliveryDaysMoscow: 3,
      deliveryNote: "Региональный склад. До Москвы 2–4 дня.",
      lastSyncAt: isoHoursAgo(30),
      lastSyncStatus: "ok",
      lastSyncCount: 0,
      ownerRole: "admin",
      lockedByAdmin: true,
      sharedWithOrgIds: [EXAMPLE_ORG_ID],
      presetId: "exist",
      logoUrl: "/suppliers/exist.png",
      emailAlias: plusAliasFor("exist"),
      apiKind: "query",
    },
    {
      id: "sup-file",
      name: "Прайс с диска",
      code: "FILE",
      source: "file",
      adapter: "generic",
      apiUrl: "",
      apiKey: "",
      apiKey2: "",
      authMode: "header",
      authHeaderName: "X-Api-Key",
      authQueryParam: "apikey",
      itemsPath: "items",
      columnMap: { ...DEFAULT_COLUMN_MAP },
      notes: "Поставщик без API — только загрузка CSV или Excel.",
      active: true,
      createdAt,
      deliveryDaysMoscow: 5,
      deliveryNote: "Самовывоз / ТК. До Москвы обычно 4–6 дней после отгрузки.",
      ownerRole: "admin",
      lockedByAdmin: true,
      sharedWithOrgIds: [EXAMPLE_ORG_ID],
      presetId: "custom-file",
      logoUrl: "",
      emailAlias: plusAliasFor("file"),
      apiKind: "file",
    },
  ];
}

export function createDemoOffers(suppliers: Supplier[]): Offer[] {
  return [...buildDemoWarehouseOffers(suppliers), ...EXTRA_ANALOGS];
}

const EXTRA_ANALOGS: Offer[] = [
  {
    id: offerKey("sup-rossko", "13.0460-7215.2"),
    supplierId: "sup-rossko",
    sku: "13.0460-7215.2",
    brand: "ATE",
    name: "Колодки тормозные передние (кросс OEM)",
    displayName: "",
    oem: "4E0698151B",
    crossOems: ["4E0698151C"],
    category: "Тормозная система",
    price: 4510,
    currency: "RUB",
    stock: 9,
    warehouse: "МСК-Юг",
    multiplicity: 1,
    deliveryDays: 1,
    updatedAt: isoHoursAgo(5),
    source: "api",
  },
  {
    id: offerKey("sup-exist", "24.0122-0165.1"),
    supplierId: "sup-exist",
    sku: "24.0122-0165.1",
    brand: "ATE",
    name: "Диск тормозной вентилируемый",
    displayName: "",
    oem: "4E0615301E",
    crossOems: ["8E0615301P"],
    category: "Тормозная система",
    price: 4980,
    currency: "RUB",
    stock: 4,
    warehouse: "МСК-Север",
    multiplicity: 1,
    deliveryDays: 3,
    updatedAt: isoHoursAgo(28),
    source: "api",
  },
];

export function createInitialStore(): StoreSnapshot {
  return {
    version: STORE_VERSION,
    suppliers: [],
    offers: [],
    logs: [],
    clients: [],
    orders: [],
    moneyMovements: [],
    supplierBills: [],
    organizations: [],
    purchases: [],
    warehouseLots: [],
    warehouseDocs: [],
    managerMemberships: [],
    scheduleDays: [],
    scheduleArchives: [],
    supplierRequests: [],
  };
}

export function rosskoPayload() {
  return {
    items: CORE_PARTS.filter((_, i) => i % 5 !== 0).map((part, index) => ({
      sku: part.sku,
      brand: part.brand,
      name: part.name,
      oem: part.oem,
      category: part.category,
      price: partPrice(part.basePrice, 1 + (index % 3) * 0.01),
      currency: "RUB",
      stock: partStock(index + 1),
      warehouse: "МСК-Юг",
      multiplicity: 1,
      deliveryDays: 1,
      cross: mergeCrosses(part.oem).join(";"),
    })),
  };
}

export function autopiterPayload() {
  return {
    data: {
      products: CORE_PARTS.filter((_, i) => i % 4 !== 3).map((part, index) => ({
        article: part.sku,
        producer: part.brand,
        title: part.name,
        analog: part.oem,
        group: part.category,
        cost: partPrice(part.basePrice, 0.94 + (index % 3) * 0.01),
        currency: "RUB",
        qty: partStock(index + 3),
        stockName: "СПБ-1",
        pack: 1,
        delivery: 2,
        cross: mergeCrosses(part.oem).join(";"),
      })),
    },
  };
}

export function existPayload() {
  return CORE_PARTS.filter((_, i) => i % 6 !== 1).map((part, index) => ({
    Артикул: part.sku,
    Бренд: part.brand,
    Наименование: part.name,
    OEM: part.oem,
    Категория: part.category,
    Цена: partPrice(part.basePrice, 1.07 + (index % 3) * 0.01),
    Валюта: "RUB",
    Остаток: partStock(index + 5),
    Склад: "МСК-Север",
    Кратность: 1,
    Срок: 3,
    Кросс: mergeCrosses(part.oem).join(";"),
  }));
}
