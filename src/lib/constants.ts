export const STORE_VERSION = 18;

export const EXAMPLE_ORG_ID = "org-example";
export const EXAMPLE_ORG_USER_ID = "usr-org";

export const DEMO_LOGIN_KEY = "SP-KEY-DEMO1";
export const DEMO_LOGIN_KEY_USER_ID = "usr-key-demo";
export const DEMO_LOGIN_KEY_CLIENT_ID = "cli-key-demo";

export const DEMO_KEYS = {
  rossko: "rk_live_demo_rossko_91f2",
  rossko2: "rk_live_demo_rossko_key2",
  autopiter: "ap_sandbox_7c4e21",
  exist: "ex-feed-demo-4401",
} as const;

export const ROSSKO_API_BASE = "https://api.rossko.ru/service/v2.1";
/** Docs https://api.autoeuro.ru/doc/v2 — JSON v2. Auth header `key`. Postman api2.ae uses api7 host (alias). */
export const AUTOEURO_API_BASE = "https://api.autoeuro.ru/api/v2/json";

export const ADAPTER_LABELS: Record<"generic" | "demo" | "rossko" | "autoeuro", string> = {
  generic: "Универсальный JSON/файл",
  demo: "Демо-коннектор",
  rossko: "Росско SOAP v2.1",
  autoeuro: "АвтоЕвро JSON v2",
};

export const FIELD_LABELS: Record<string, string> = {
  sku: "Артикул",
  brand: "Бренд",
  name: "Наименование",
  oem: "OEM / оригинал",
  category: "Категория",
  price: "Цена",
  currency: "Валюта",
  stock: "Остаток",
  warehouse: "Склад",
  multiplicity: "Кратность",
  deliveryDays: "Срок до Москвы, дн.",
};

export const AUTH_MODE_LABELS = {
  bearer: "Bearer-токен",
  header: "Заголовок",
  query: "Параметр URL",
} as const;
