import assert from "node:assert/strict";
import { abcpMd5, abcpRowsToOffers } from "../src/lib/abcp";
import { bergRowsToOffers, normalizeBergBaseUrl } from "../src/lib/berg";
import { FORUM_AUTO_API_BASE, BERG_API_BASE, IXORA_API_BASE } from "../src/lib/constants";
import { forumRowsToOffers, normalizeForumBaseUrl } from "../src/lib/forum-auto";
import { ixoraRowsToOffers, normalizeIxoraBaseUrl, parseIxoraDetails } from "../src/lib/ixora";
import { presetById } from "../src/lib/supplier-presets";
import { DEFAULT_COLUMN_MAP, type Supplier } from "../src/lib/types";

const base = {
  id: "sup-test",
  name: "Test",
  code: "T",
  source: "api" as const,
  adapter: "generic" as const,
  apiUrl: "",
  apiKey: "k",
  apiKey2: "p",
  authMode: "header" as const,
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

assert.equal(normalizeForumBaseUrl("https://api.forum-auto.ru"), FORUM_AUTO_API_BASE);
assert.equal(normalizeBergBaseUrl("https://api.berg.ru"), BERG_API_BASE);
assert.equal(normalizeIxoraBaseUrl("https://ws.ixora-auto.ru"), IXORA_API_BASE);

const forumOffers = forumRowsToOffers(
  { ...base, adapter: "forum" },
  [{ gid: "12", brand: "KNECHT", art: "OC47", name: "Фильтр", num: 3, price: 100, d_deliv: 1, whse: "МСК", kr: 1 }],
);
assert.equal(forumOffers.length, 1);
assert.equal(forumOffers[0].sku, "OC47");
assert.equal(forumOffers[0].stock, 3);

const bergOffers = bergRowsToOffers(
  { ...base, adapter: "berg" },
  [{ resource_article: "OC47", brand_name: "KNECHT", price: 200, quantity: 5, warehouse: "ЦС" }],
);
assert.equal(bergOffers.length, 1);
assert.equal(bergOffers[0].price, 200);

assert.equal(abcpMd5("test"), "098f6bcd4621d373cade4e832627b4f6");
assert.equal(abcpMd5("098f6bcd4621d373cade4e832627b4f6"), "098f6bcd4621d373cade4e832627b4f6");
const abcpOffers = abcpRowsToOffers(
  { ...base, adapter: "abcp" },
  [{ number: "OC47", brand: "KNECHT", price: 10, availability: 2, deliveryPeriod: 3, itemKey: "ik" }],
);
assert.equal(abcpOffers[0].deliveryDays, 3);

const ixoraXml = {
  Envelope: {
    Body: {
      FindResponse: {
        FindResult: {
          DetailInfo: [{ number: "OC47", maker: "KNECHT", price: "55", quantity: "1", days: "2", orderreference: "ref1" }],
        },
      },
    },
  },
};
const ixoraRows = parseIxoraDetails(ixoraXml);
const ixoraOffers = ixoraRowsToOffers({ ...base, adapter: "ixora" }, ixoraRows);
assert.equal(ixoraOffers.length, 1);
assert.equal(ixoraOffers[0].stockId, "ref1");

const motex = presetById("motexc");
assert.ok(motex);
assert.ok(motex!.apiKind === "header" || motex!.apiKind === "abcp-json" || motex!.apiKind === "file");
assert.match(motex!.aliases?.join(" ") || "motexc", /motex/i);

const stparts = presetById("stparts");
assert.ok(stparts);
assert.equal(stparts!.apiKind, "abcp-json");
assert.equal(stparts!.adapter, "abcp");
assert.match(stparts!.apiUrl || "", /stparts\.public\.api\.abcp\.ru/i);

assert.equal(presetById("forum-auto")?.adapter, "forum");
assert.equal(presetById("berg")?.adapter, "berg");
assert.equal(presetById("shate-m")?.adapter, "shate");
assert.equal(presetById("ixora")?.adapter, "ixora");
assert.equal(presetById("abcp")?.adapter, "abcp");

console.log("live-adapters-check: ok");
