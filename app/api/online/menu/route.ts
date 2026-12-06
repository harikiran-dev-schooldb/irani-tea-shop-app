import { and, eq, gt } from "drizzle-orm";
import { NextResponse } from "next/server";
import { otpConfigured } from "@/lib/customer-verification";
import { getDb } from "@/db";
import { menuItems } from "@/db/schema";
import { onlineEnabled, deliveryFee, deliveryMinimum } from "@/lib/online-ordering";
import { paytmConfig } from "@/lib/paytm-provider";
import { onlineAvailability, readOnlineSettings } from "@/lib/online-settings";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const [items,settings] = await Promise.all([
      getDb().select({ id: menuItems.id, name: menuItems.name, category: menuItems.category, price: menuItems.price })
        .from(menuItems).where(and(eq(menuItems.isAvailable, true), gt(menuItems.stockQty, 0), gt(menuItems.price, 0))).orderBy(menuItems.category, menuItems.name),
      readOnlineSettings(),
    ]);
    const availability=onlineAvailability(settings),paytm=paytmConfig();
    return NextResponse.json({ items, enabled: onlineEnabled() && settings.acceptingOrders && otpConfigured(), delivery: settings.deliveryEnabled, fee: deliveryFee(), minimum: deliveryMinimum(),openNow:availability.openNow,slots:availability.slots,prepMinutes:settings.prepMinutes,payments:{cash:true,upi:paytm?.mode==="production"} }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Menu temporarily unavailable." }, { status: 503 });
  }
}
