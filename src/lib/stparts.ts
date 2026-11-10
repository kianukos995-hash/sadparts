/**
 * STparts — на платформе ABCP Public API (host *.public.api.abcp.ru).
 * Live: тот же probe/search что у ABCP (login + MD5).
 */
import {
  abcpProbe,
  abcpSearch,
  isAbcpSupplier,
  normalizeAbcpBaseUrl,
  type AbcpBrandHit,
} from "@/lib/abcp";
import type { Offer, Supplier } from "@/lib/types";

export const STPARTS_DEFAULT_HOST = "https://stparts.public.api.abcp.ru";

export function isStpartsSupplier(supplier: Supplier) {
  const blob = `${supplier.name} ${supplier.code} ${supplier.presetId || ""} ${supplier.apiUrl || ""}`;
  return /stparts|стпартс|st parts/i.test(blob);
}

export function ensureStpartsAbcpShape(supplier: Supplier): Supplier {
  const host = normalizeAbcpBaseUrl(supplier.apiUrl) || STPARTS_DEFAULT_HOST;
  return {
    ...supplier,
    apiUrl: host,
    adapter: "abcp",
    apiKind: "abcp-json",
    source: "api",
    authMode: "query",
    authQueryParam: "userpsw",
    presetId: supplier.presetId || "stparts",
  };
}

export async function stpartsProbe(supplier: Supplier) {
  const ready = ensureStpartsAbcpShape(supplier);
  if (!ready.apiKey.trim() || !ready.apiKey2.trim()) {
    return {
      ok: false as const,
      message: "STparts (ABCP): нужны userlogin (KEY1) и пароль (KEY2). Host по умолчанию stparts.public.api.abcp.ru.",
      method: "keys",
      supplier: ready,
    };
  }
  const result = await abcpProbe(ready);
  return {
    ...result,
    message: result.message.replace(/^Live OK: ABCP/, "Live OK: STparts/ABCP"),
    method: result.method || "search/brands",
  };
}

export async function stpartsSearch(
  supplier: Supplier,
  query: string,
  opts?: { brand?: string },
): Promise<{
  offers: Offer[];
  message?: string;
  live: boolean;
  brandOptions?: AbcpBrandHit[];
  needsBrand?: boolean;
}> {
  const ready = ensureStpartsAbcpShape(supplier);
  return abcpSearch(ready, query, opts);
}

export function stpartsUsesAbcp(supplier: Supplier) {
  return isStpartsSupplier(supplier) || (isAbcpSupplier(supplier) && isStpartsSupplier(supplier));
}
