/**
 * Live probe against real supplier hosts.
 * Env:
 *   ROSSKO_KEY1 / ROSSKO_KEY2 — optional Rossko check
 *   PROBE_URL / PROBE_KEY / PROBE_KEY2 / PROBE_AUTH — optional JSON feed check
 * Demo keys always fail.
 */
import assert from "node:assert/strict";
import { DEMO_KEYS, ROSSKO_API_BASE } from "../src/lib/constants";
import { probeSupplier } from "../src/lib/supplier-probe";
import type { Supplier } from "../src/lib/types";
import { DEFAULT_COLUMN_MAP } from "../src/lib/types";

function baseSupplier(partial: Partial<Supplier>): Supplier {
  return {
    id: partial.id || "probe",
    name: partial.name || "Probe",
    code: partial.code || "PROBE",
    source: partial.source || "api",
    adapter: partial.adapter || "generic",
    apiUrl: partial.apiUrl || "",
    apiKey: partial.apiKey || "",
    apiKey2: partial.apiKey2 || "",
    authMode: partial.authMode || "header",
    authHeaderName: partial.authHeaderName || "X-Api-Key",
    authQueryParam: partial.authQueryParam || "apikey",
    itemsPath: partial.itemsPath ?? "items",
    columnMap: { ...DEFAULT_COLUMN_MAP },
    notes: "",
    active: true,
    createdAt: new Date().toISOString(),
    deliveryDaysMoscow: 1,
    deliveryNote: "",
    ownerRole: "admin",
    lockedByAdmin: false,
    sharedWithOrgIds: [],
    ...partial,
  };
}

async function main() {
  const origin = new URL("http://127.0.0.1:888");

  const demo = await probeSupplier(
    baseSupplier({
      adapter: "rossko",
      apiUrl: ROSSKO_API_BASE,
      apiKey: DEMO_KEYS.rossko,
      apiKey2: DEMO_KEYS.rossko2,
    }),
    origin,
  );
  assert.equal(demo.ok, false);
  assert.equal(demo.code, "demo");
  console.log("demo keys rejected: ok");

  const mock = await probeSupplier(
    baseSupplier({
      apiUrl: "/api/mock-suppliers/autopiter",
      apiKey: "anything",
      authMode: "bearer",
      itemsPath: "data.products",
    }),
    origin,
  );
  assert.equal(mock.ok, false);
  assert.equal(mock.code, "mock");
  console.log("mock url rejected: ok");

  const key1 = process.env.ROSSKO_KEY1?.trim();
  const key2 = process.env.ROSSKO_KEY2?.trim();
  if (key1 && key2) {
    const live = await probeSupplier(
      baseSupplier({
        id: "sup-rossko-live",
        name: "Росско",
        code: "ROSSKO",
        adapter: "rossko",
        apiUrl: ROSSKO_API_BASE,
        apiKey: key1,
        apiKey2: key2,
      }),
      origin,
    );
    console.log("rossko live:", live);
    assert.equal(live.code === "demo", false);
  } else {
    console.log("rossko live: skipped (set ROSSKO_KEY1/ROSSKO_KEY2)");
  }

  const probeUrl = process.env.PROBE_URL?.trim();
  if (probeUrl) {
    const feed = await probeSupplier(
      baseSupplier({
        id: "sup-feed-live",
        apiUrl: probeUrl,
        apiKey: process.env.PROBE_KEY || "",
        apiKey2: process.env.PROBE_KEY2 || "",
        authMode: (process.env.PROBE_AUTH as Supplier["authMode"]) || "header",
        itemsPath: process.env.PROBE_ITEMS_PATH || "items",
      }),
      origin,
    );
    console.log("json feed live:", feed);
  }

  const aeKey = process.env.AUTOEURO_KEY?.trim();
  if (aeKey) {
    const { autoeuroProbe } = await import("../src/lib/autoeuro");
    const { AUTOEURO_API_BASE } = await import("../src/lib/constants");
    const ae = await autoeuroProbe(
      baseSupplier({
        id: "sup-ae-live",
        name: "Авто-Евро",
        code: "EVRO",
        adapter: "autoeuro",
        apiKind: "autoeuro-json",
        apiUrl: AUTOEURO_API_BASE,
        apiKey: aeKey,
        authHeaderName: "key",
      }),
    );
    console.log("autoeuro live:", ae.message, "deliveries", ae.deliveries.length);
  } else {
    console.log("autoeuro live: skipped (set AUTOEURO_KEY)");
  }

  console.log("supplier-live-check: ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
