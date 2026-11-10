/**
 * MoTexC / Motex — file-only stub.
 * Live API intentionally not implemented: no public OpenAPI/contract in-repo.
 * Sources checked: motexc.ru (manager API), api.motexc.by (swagger often 403).
 * TODO: after manager docs — probe + search + masked capture JSON.
 */
export const MOTEX_LIVE_TODO =
  "MoTexC: live API пока не подключён (нет публичной схемы). Используйте файл/почту или передайте docs от менеджера.";

export function isMotexSupplierName(nameOrCode: string) {
  return /motex|мотекс/i.test(nameOrCode);
}
