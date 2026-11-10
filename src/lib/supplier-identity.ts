import type { Supplier } from "@/lib/types";

/** Browser-safe identity helpers (no node: imports). */

export function isMotexSupplier(supplier: Pick<Supplier, "name" | "code" | "presetId" | "apiUrl">) {
  const blob = `${supplier.name} ${supplier.code} ${supplier.presetId || ""} ${supplier.apiUrl || ""}`;
  return /motex|мотекс|motix|motexc/i.test(blob);
}

export function isStpartsSupplier(supplier: Pick<Supplier, "name" | "code" | "presetId" | "apiUrl">) {
  const blob = `${supplier.name} ${supplier.code} ${supplier.presetId || ""} ${supplier.apiUrl || ""}`;
  return /stparts|стпартс|st parts/i.test(blob);
}
