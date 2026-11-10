/**
 * MoTexC / Motex / Motix — live API после доки от менеджера.
 * Пока: явный stub-путь probe (не угадываем endpoint), capture при появлении URL.
 */
import { captureSupplierResponse, classifyFetchError } from "@/lib/supplier-debug-log";
import { resolveSafeUrl } from "@/lib/safe-fetch";
import type { Offer, Supplier } from "@/lib/types";
import { searchCatalog } from "@/lib/file-catalog";

export const MOTEX_WAITING_DOCS =
  "MoTexC/Motix: ждём API-доку и host от менеджера. Ключ можно сохранить заранее; live probe заработает после URL.";

export function isMotexSupplier(supplier: Supplier) {
  const blob = `${supplier.name} ${supplier.code} ${supplier.presetId || ""} ${supplier.apiUrl || ""}`;
  return /motex|мотекс|motix|motexc/i.test(blob);
}

export async function motexProbe(supplier: Supplier): Promise<{
  ok: boolean;
  message: string;
  method?: string;
  code?: "ok" | "other" | "http" | "auth" | "offline" | "timeout";
  status?: number;
  supplier: Supplier;
}> {
  const host = supplier.apiUrl.trim();
  if (!host) {
    return {
      ok: false,
      code: "other",
      method: "motex-stub",
      message: MOTEX_WAITING_DOCS,
      supplier,
    };
  }
  if (!supplier.apiKey.trim()) {
    return {
      ok: false,
      code: "other",
      method: "motex-stub",
      message: "MoTexC: есть URL, но нет KEY1. Вставьте ключ из кабинета менеджера.",
      supplier,
    };
  }

  try {
    const origin = new URL(host.startsWith("http") ? host : `https://${host}`);
    const target = await resolveSafeUrl(host.replace(/\/+$/, ""), origin);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch(target, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": "SadParts/motex",
          [supplier.authHeaderName || "X-Api-Key"]: supplier.apiKey.trim(),
          ...(supplier.apiKey2.trim()
            ? { "X-Api-Key-2": supplier.apiKey2.trim() }
            : {}),
        },
        cache: "no-store",
        signal: controller.signal,
      });
      const text = await response.text();
      await captureSupplierResponse({
        supplierId: supplier.id,
        label: "motex probe response",
        kind: "json",
        body: text,
        secrets: [supplier.apiKey, supplier.apiKey2],
        meta: {
          url: target.toString().replace(supplier.apiKey, "***"),
          status: response.status,
          ok: response.ok,
        },
      });
      if (!response.ok) {
        return {
          ok: false,
          code: response.status === 401 || response.status === 403 ? "auth" : "http",
          status: response.status,
          method: "GET host",
          message: `MoTexC HTTP ${response.status}: host ответил, но не OK. Нужна схема API от менеджера (path поиска).`,
          supplier: { ...supplier, source: "api", apiKind: supplier.apiKind === "file" ? "header" : supplier.apiKind },
        };
      }
      return {
        ok: true,
        code: "ok",
        method: "GET host",
        message: "MoTexC: host отвечает 200. Полный search — после доки (path/поля).",
        supplier: { ...supplier, source: "api" },
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return {
        ok: false,
        code: "timeout",
        method: "GET host",
        message: "MoTexC: timeout на host",
        supplier,
      };
    }
    const c = classifyFetchError(error);
    return {
      ok: false,
      code: c.code === "demo" || c.code === "mock" || c.code === "parse" ? "other" : c.code,
      status: c.status,
      method: "GET host",
      message: `MoTexC: ${c.message}`,
      supplier,
    };
  }
}

/** Пока нет публичной схемы поиска — только файл/каталог. */
export async function motexSearch(
  supplier: Supplier,
  query: string,
): Promise<{ offers: Offer[]; message?: string; live: boolean }> {
  const fileHits = await searchCatalog(supplier, query, 80);
  if (!supplier.apiUrl.trim()) {
    return {
      offers: fileHits,
      live: false,
      message: fileHits.length ? undefined : MOTEX_WAITING_DOCS,
    };
  }
  return {
    offers: fileHits,
    live: false,
    message:
      fileHits.length
        ? undefined
        : "MoTexC: host есть, но search path ещё не описан в доке — используйте прайс или дождитесь схемы.",
  };
}
