/**
 * STparts — file-only stub.
 * Live API intentionally not implemented: no public docs (manager-only web pricing).
 * TODO: after manager docs — probe + search + masked capture JSON.
 */
export const STPARTS_LIVE_TODO =
  "STparts: live API пока не подключён (нет публичной документации). Используйте файл/почту или передайте docs от менеджера.";

export function isStpartsSupplierName(nameOrCode: string) {
  return /stparts|стпартс|st parts/i.test(nameOrCode);
}
