import { readSettings } from "@/lib/server-store";
import { resolveSite } from "@/lib/site-config";

/** Публичный костяк витрины (без секретов). */
export async function GET() {
  const settings = await readSettings();
  const site = resolveSite(settings);
  if (!site.enabled) {
    return Response.json({ enabled: false, site: null });
  }
  return Response.json({
    enabled: true,
    site: {
      brandName: site.brandName,
      tagline: site.tagline,
      phone: site.phone,
      email: site.email,
      address: site.address,
      heroTitle: site.heroTitle,
      heroText: site.heroText,
      accent: site.accent,
      showQuote: site.showQuote,
      showCart: site.showCart,
      showOrders: site.showOrders,
      showGarage: site.showGarage,
    },
  });
}
