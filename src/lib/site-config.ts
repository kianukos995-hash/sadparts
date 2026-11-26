import type { AppSettings, SiteConfig } from "@/lib/types";

export const DEFAULT_SITE: SiteConfig = {
  enabled: false,
  brandName: "SadParts",
  tagline: "Проценка и заказ автозапчастей",
  phone: "",
  email: "",
  address: "",
  heroTitle: "Найдите запчасть по артикулу",
  heroText: "Корзина, заказы, выдача и отгрузки — в одном кабинете.",
  accent: "#b45309",
  showQuote: true,
  showCart: true,
  showOrders: true,
  showGarage: true,
};

export function resolveSite(settings: Pick<AppSettings, "site" | "sellerTitle" | "sellerAddress">): SiteConfig {
  const base = { ...DEFAULT_SITE, ...(settings.site ?? {}) };
  if (!base.brandName.trim()) base.brandName = settings.sellerTitle?.split(",")[0]?.trim() || "SadParts";
  if (!base.address.trim()) base.address = settings.sellerAddress || "";
  return base;
}
