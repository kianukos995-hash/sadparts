import { DEMO_KEYS } from "@/lib/constants";
import { autoeuroProbe, isAutoeuroSupplier } from "@/lib/autoeuro";
import { getByPath } from "@/lib/json-path";
import { ensureRosskoDelivery, isRosskoDemo, isRosskoSupplier, rosskoDetails } from "@/lib/rossko";
import { fetchFeed } from "@/lib/safe-fetch";
import { captureSupplierResponse, classifyFetchError } from "@/lib/supplier-debug-log";
import type { Supplier } from "@/lib/types";

const DEMO_KEY_VALUES = new Set<string>(Object.values(DEMO_KEYS));

export type ProbeResult = {
  ok: boolean;
  stage: "keys" | "network" | "auth" | "parse";
  code: "ok" | "offline" | "timeout" | "auth" | "http" | "parse" | "demo" | "mock" | "other";
  message: string;
  status?: number;
  items?: number;
  deliveries?: number;
  url?: string;
  preview?: string;
};

function isDemoSupplierKeys(supplier: Supplier) {
  if (isRosskoDemo(supplier)) return true;
  if (DEMO_KEY_VALUES.has(supplier.apiKey.trim()) || DEMO_KEY_VALUES.has(supplier.apiKey2.trim())) {
    return true;
  }
  return false;
}

export async function probeSupplier(supplier: Supplier, origin: URL): Promise<ProbeResult> {
  if (isDemoSupplierKeys(supplier)) {
    return {
      ok: false,
      stage: "keys",
      code: "demo",
      message: "Демо-ключи не считаются успехом. Укажите боевые KEY1/KEY2 из кабинета поставщика.",
    };
  }

  if (supplier.apiUrl?.includes("/api/mock-suppliers")) {
    return {
      ok: false,
      stage: "keys",
      code: "mock",
      message: "URL указывает на mock-suppliers — это не live API.",
    };
  }

  if (isAutoeuroSupplier(supplier) || supplier.adapter === "autoeuro") {
    if (!supplier.apiKey.trim()) {
      return {
        ok: false,
        stage: "keys",
        code: "other",
        message: "Для АвтоЕвро нужен API-ключ (header key) из ЛК shop.autoeuro.ru.",
      };
    }
    try {
      const result = await autoeuroProbe(supplier);
      return {
        ok: true,
        stage: "parse",
        code: "ok",
        message: result.message,
        deliveries: result.deliveries.length,
        url: result.supplier.apiUrl,
      };
    } catch (error) {
      const classified = classifyFetchError(error);
      return {
        ok: false,
        stage:
          classified.code === "timeout" || classified.code === "offline"
            ? "network"
            : classified.code === "auth"
              ? "auth"
              : "network",
        code: classified.code,
        message: classified.message,
        status: classified.status,
      };
    }
  }

  if (isRosskoSupplier(supplier) || supplier.adapter === "rossko") {
    if (!supplier.apiKey.trim() || !supplier.apiKey2.trim()) {
      return {
        ok: false,
        stage: "keys",
        code: "other",
        message: "Для Росско нужны оба ключа: KEY1 и KEY2.",
      };
    }
    try {
      const ready = await ensureRosskoDelivery(supplier);
      const details = await rosskoDetails(ready);
      if (!details.success) {
        return {
          ok: false,
          stage: "auth",
          code: "auth",
          message: details.message || "GetCheckoutDetails: ключи не приняты",
          deliveries: details.deliveries.length,
        };
      }
      return {
        ok: true,
        stage: "parse",
        code: "ok",
        message: `Live OK: GetCheckoutDetails, доставок ${details.deliveries.length}`,
        deliveries: details.deliveries.length,
        url: ready.apiUrl,
      };
    } catch (error) {
      const classified = classifyFetchError(error);
      return {
        ok: false,
        stage:
          classified.code === "timeout"
            ? "network"
            : classified.code === "offline"
              ? "network"
              : classified.code === "auth"
                ? "auth"
                : "network",
        code: classified.code,
        message: classified.message,
        status: classified.status,
      };
    }
  }

  if (supplier.source !== "api" || !supplier.apiUrl.trim()) {
    return {
      ok: false,
      stage: "keys",
      code: "other",
      message: "Нет API URL для проверки",
    };
  }

  if (!supplier.apiKey.trim() && supplier.authMode !== "query") {
    // some feeds may be open; still allow but warn via empty key path only for query/open
  }

  try {
    const feed = await fetchFeed({
      url: supplier.apiUrl,
      apiKey: supplier.apiKey,
      apiKey2: supplier.apiKey2,
      authMode: supplier.authMode,
      authHeaderName: supplier.authHeaderName,
      authQueryParam: supplier.authQueryParam,
      origin,
    });
    const preview = await captureSupplierResponse({
      supplierId: supplier.id,
      label: "supplier-probe response",
      kind: "json",
      body: feed.body,
      secrets: [supplier.apiKey, supplier.apiKey2],
      meta: { url: feed.url, contentType: feed.contentType },
    });

    let payload: unknown;
    try {
      payload = JSON.parse(feed.body) as unknown;
    } catch {
      return {
        ok: false,
        stage: "parse",
        code: "parse",
        message: "Сеть OK, но ответ не JSON",
        url: feed.url,
        preview: preview.slice(0, 400),
      };
    }

    const extracted = getByPath(payload, supplier.itemsPath);
    const items = Array.isArray(extracted) ? extracted : Array.isArray(payload) ? payload : null;
    if (!items) {
      return {
        ok: false,
        stage: "parse",
        code: "parse",
        message: supplier.itemsPath
          ? `Auth/сеть OK, но нет массива по пути «${supplier.itemsPath}»`
          : "Auth/сеть OK, но корень ответа не массив",
        url: feed.url,
        preview: preview.slice(0, 400),
      };
    }

    return {
      ok: true,
      stage: "parse",
      code: "ok",
      message: `Live OK: JSON, позиций ${items.length}`,
      items: items.length,
      url: feed.url,
      preview: preview.slice(0, 400),
    };
  } catch (error) {
    const classified = classifyFetchError(error);
    return {
      ok: false,
      stage:
        classified.code === "auth"
          ? "auth"
          : classified.code === "parse"
            ? "parse"
            : "network",
      code: classified.code,
      message: classified.message,
      status: classified.status,
    };
  }
}
