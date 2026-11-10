import assert from "node:assert/strict";
import { AUTOEURO_API_BASE } from "../src/lib/constants";
import {
  autoeuroItemsToOffers,
  isAutoeuroSupplier,
  normalizeAutoeuroBaseUrl,
} from "../src/lib/autoeuro";
import type { Supplier } from "../src/lib/types";
import { DEFAULT_COLUMN_MAP } from "../src/lib/types";

assert.equal(normalizeAutoeuroBaseUrl(""), AUTOEURO_API_BASE);
assert.equal(normalizeAutoeuroBaseUrl("https://api.autoeuro.ru"), "https://api.autoeuro.ru/api/v2/json");
assert.equal(normalizeAutoeuroBaseUrl("https://api7.autoeuro.ru/"), "https://api7.autoeuro.ru/api/v2/json");
assert.equal(
  normalizeAutoeuroBaseUrl("https://api.autoeuro.ru/api/v2/json/get_balance"),
  "https://api.autoeuro.ru/api/v2/json",
);
assert.equal(normalizeAutoeuroBaseUrl("https://shop.autoeuro.ru/cabinet"), AUTOEURO_API_BASE);

const notAe = {
  id: "x",
  name: "Au",
  code: "AU",
  source: "api",
  adapter: "generic",
  apiUrl: "https://shop.autoeuro.ru",
  apiKey: "",
  apiKey2: "",
  authMode: "header",
  authHeaderName: "X-Api-Key",
  authQueryParam: "apikey",
  itemsPath: "items",
  columnMap: { ...DEFAULT_COLUMN_MAP },
  notes: "",
  active: true,
  createdAt: new Date().toISOString(),
  deliveryDaysMoscow: 2,
  deliveryNote: "",
} as Supplier;
assert.equal(isAutoeuroSupplier(notAe), false);

const supplier = {
  id: "sup-ae",
  name: "Авто-Евро",
  code: "EVRO",
  source: "api",
  adapter: "autoeuro",
  apiUrl: AUTOEURO_API_BASE,
  apiKey: "test-key",
  apiKey2: "",
  authMode: "header",
  authHeaderName: "key",
  authQueryParam: "key",
  itemsPath: "DATA",
  columnMap: { ...DEFAULT_COLUMN_MAP },
  notes: "",
  active: true,
  createdAt: new Date().toISOString(),
  deliveryDaysMoscow: 2,
  deliveryNote: "",
  ownerRole: "admin",
  lockedByAdmin: false,
  sharedWithOrgIds: [],
  presetId: "avto-evro",
  apiKind: "autoeuro-json",
} as Supplier;

assert.equal(isAutoeuroSupplier(supplier), true);

const offers = autoeuroItemsToOffers(supplier, [
  {
    offer_key: "ok1",
    brand: "KNECHT",
    code: "OC47",
    name: "Фильтр",
    price: "1234.5",
    amount: "3",
    packing: "1",
    warehouse_name: "МСК",
    delivery_time: null,
    product_id: 42,
  },
  {
    offer_key: "ok2",
    brand: "Renault",
    code: "261651140R",
    name: "фонарь",
    price: "1429",
    amount: "2",
    packing: "1",
    warehouse_name: "МСК",
    delivery_time: "2026-11-17 12:00:00",
    cross: 0,
  },
]);
assert.equal(offers.length, 2);
assert.equal(offers[0].sku, "OC47");
assert.equal(offers[0].brand, "KNECHT");
assert.equal(offers[0].price, 1234.5);
assert.equal(offers[0].stock, 3);
assert.equal(offers[0].stockId, "ok1");
assert.match(offers[1].name, /кросс/i);
assert.ok((offers[1].crossOems ?? []).includes("OC47"));

console.log("autoeuro-check: ok");
