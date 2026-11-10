import { DEMO_KEYS } from "@/lib/constants";
import { abcpProbe, isAbcpSupplier } from "@/lib/abcp";
import { isMotexSupplier, motexProbe } from "@/lib/motex";
import { isStpartsSupplier, stpartsProbe } from "@/lib/stparts";
import { autoeuroProbe, isAutoeuroSupplier } from "@/lib/autoeuro";
import { bergProbe, isBergSupplier } from "@/lib/berg";
import { forumProbe, isForumAutoSupplier } from "@/lib/forum-auto";
import { ixoraProbe, isIxoraSupplier } from "@/lib/ixora";
import { getByPath } from "@/lib/json-path";
import { ensureRosskoDelivery, isRosskoDemo, isRosskoSupplier, rosskoDetails } from "@/lib/rossko";
import { fetchFeed } from "@/lib/safe-fetch";
import { isShateSupplier, shateProbe } from "@/lib/shate-m";
import { captureSupplierResponse, classifyFetchError } from "@/lib/supplier-debug-log";
import { looksMaskedSecret } from "@/lib/suppliers-scope";
import type { Supplier } from "@/lib/types";

const DEMO_KEY_VALUES = new Set<string>(Object.values(DEMO_KEYS));

export type ProbeResult = {
  ok: boolean;
  stage: "keys" | "network" | "auth" | "parse";
  code: "ok" | "offline" | "timeout" | "auth" | "http" | "parse" | "demo" | "mock" | "other";
  message: string;
  /** Метод/действие без секретов: get_balance, GetCheckoutDetails… */
  method?: string;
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

function mapLiveError(error: unknown): ProbeResult {
  const classified = classifyFetchError(error);
  return {
    ok: false,
    stage:
      classified.code === "timeout" || classified.code === "offline"
        ? "network"
        : classified.code === "auth"
          ? "auth"
          : classified.code === "parse"
            ? "parse"
            : "network",
    code: classified.code,
    message: classified.message,
    status: classified.status,
  };
}

export async function probeSupplier(supplier: Supplier, origin: URL): Promise<ProbeResult> {
  const key1IsMask = Boolean(supplier.apiKey.trim()) && looksMaskedSecret(supplier.apiKey);
  const key2IsMask = Boolean(supplier.apiKey2.trim()) && looksMaskedSecret(supplier.apiKey2);
  if (key1IsMask || key2IsMask) {
    return {
      ok: false,
      stage: "keys",
      code: "other",
      message:
        "В поле ключа маска (****/••••), не секрет. Откройте карточку → вставьте боевой ключ заново → Сохранить → Проверить.",
    };
  }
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
        method: "get_balance + get_deliveries",
        message: result.message,
        deliveries: result.deliveries.length,
        url: result.supplier.apiUrl,
      };
    } catch (error) {
      return mapLiveError(error);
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
        method: "GetCheckoutDetails",
        message: `Live OK: GetCheckoutDetails, доставок ${details.deliveries.length}`,
        deliveries: details.deliveries.length,
        url: ready.apiUrl,
      };
    } catch (error) {
      return mapLiveError(error);
    }
  }

  if (isForumAutoSupplier(supplier) || supplier.adapter === "forum") {
    if (!supplier.apiKey.trim() || !supplier.apiKey2.trim()) {
      return {
        ok: false,
        stage: "keys",
        code: "other",
        message: "Для Forum-Auto нужны login (KEY1) и pass (KEY2).",
      };
    }
    try {
      const result = await forumProbe(supplier);
      return { ok: true, stage: "parse", code: "ok", message: result.message, url: result.supplier.apiUrl };
    } catch (error) {
      return mapLiveError(error);
    }
  }

  if (isBergSupplier(supplier) || supplier.adapter === "berg") {
    if (!supplier.apiKey.trim()) {
      return {
        ok: false,
        stage: "keys",
        code: "other",
        message: "Для BERG нужен API-ключ (X-Berg-API-Key).",
      };
    }
    try {
      const result = await bergProbe(supplier);
      return { ok: true, stage: "parse", code: "ok", message: result.message, url: result.supplier.apiUrl };
    } catch (error) {
      return mapLiveError(error);
    }
  }

  if (isStpartsSupplier(supplier)) {
    if (!supplier.apiKey.trim() || !supplier.apiKey2.trim()) {
      return {
        ok: false,
        stage: "keys",
        code: "other",
        message: "STparts (ABCP): нужны userlogin (KEY1) и пароль (KEY2).",
      };
    }
    try {
      const result = await stpartsProbe(supplier);
      if (!result.ok) {
        return {
          ok: false,
          stage: "keys",
          code: "other",
          method: result.method,
          message: result.message,
        };
      }
      return {
        ok: true,
        stage: "parse",
        code: "ok",
        method: result.method || "search/brands",
        message: result.message,
        url: result.supplier.apiUrl,
      };
    } catch (error) {
      return mapLiveError(error);
    }
  }

  if (isAbcpSupplier(supplier) || supplier.adapter === "abcp") {
    if (!supplier.apiUrl.trim() || !supplier.apiKey.trim() || !supplier.apiKey2.trim()) {
      return {
        ok: false,
        stage: "keys",
        code: "other",
        message: "Для ABCP нужны host, userlogin (KEY1) и пароль (KEY2).",
      };
    }
    try {
      const result = await abcpProbe(supplier);
      return {
        ok: true,
        stage: "parse",
        code: "ok",
        method: result.method || "search/brands",
        message: result.message,
        items: result.items,
        url: result.supplier.apiUrl,
      };
    } catch (error) {
      return mapLiveError(error);
    }
  }

  if (isMotexSupplier(supplier)) {
    try {
      const result = await motexProbe(supplier);
      return {
        ok: result.ok,
        stage: result.ok ? "parse" : "keys",
        code: result.code || (result.ok ? "ok" : "other"),
        method: result.method,
        message: result.message,
        status: result.status,
        url: result.supplier.apiUrl || undefined,
      };
    } catch (error) {
      return mapLiveError(error);
    }
  }

  if (isShateSupplier(supplier) || supplier.adapter === "shate") {
    if (!supplier.apiUrl.trim() || !supplier.apiKey.trim()) {
      return {
        ok: false,
        stage: "keys",
        code: "other",
        message: "Для ШАТЕ-М нужны API-host от менеджера и Login/ApiKey (KEY1).",
      };
    }
    try {
      const result = await shateProbe(supplier);
      return { ok: true, stage: "parse", code: "ok", message: result.message, url: result.supplier.apiUrl };
    } catch (error) {
      return mapLiveError(error);
    }
  }

  if (isIxoraSupplier(supplier) || supplier.adapter === "ixora") {
    if (!supplier.apiKey.trim()) {
      return {
        ok: false,
        stage: "keys",
        code: "other",
        message: "Для Ixora нужен AuthCode (KEY1).",
      };
    }
    try {
      const result = await ixoraProbe(supplier);
      return { ok: true, stage: "parse", code: "ok", message: result.message, url: result.supplier.apiUrl };
    } catch (error) {
      return mapLiveError(error);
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
    return mapLiveError(error);
  }
}
