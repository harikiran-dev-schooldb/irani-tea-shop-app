import { and, desc, eq, getTableColumns, gte, lt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { dailyClosings, menuItems, orders, orderItems, transactions } from "@/db/schema";
import { authorizeShopRequest } from "@/lib/shop-auth";
import { monthBounds, monthKey } from "@/lib/monthly-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const auth = await authorizeShopRequest(request);
  if (auth instanceof NextResponse) return auth;
  if(auth.role==="cashier")return NextResponse.json({error:"Manager access required."},{status:403});
  const month = new URL(request.url).searchParams.get("month") ?? monthKey(new Date());
  let bounds: ReturnType<typeof monthBounds>;
  try { bounds = monthBounds(month); }
  catch { return NextResponse.json({ error: "Choose a valid month." }, { status: 400, headers }); }
  try {
    const db = getDb();
    const { start, end, firstDay, nextDay } = bounds;
    // Each query is date bounded, with no arbitrary row cap. The order-item
    // join ensures every line belongs to an order in the requested month.
    const [menu, orderRows, lines, entries, closings] = await Promise.all([
      db.select().from(menuItems).orderBy(menuItems.name),
      db.select({...getTableColumns(orders),refunded:sql<boolean>`exists(select 1 from order_refunds r where r.order_id=${orders.id})`,protectedReceipt:sql<boolean>`exists(select 1 from checkout_requests c where c.order_id=${orders.id})`}).from(orders).where(and(gte(orders.createdAt,start),lt(orders.createdAt,end))).orderBy(desc(orders.createdAt)),
      db.select({ id:orderItems.id,orderId:orderItems.orderId,menuItemId:orderItems.menuItemId,name:orderItems.name,quantity:orderItems.quantity,unitPrice:orderItems.unitPrice })
        .from(orderItems).innerJoin(orders,eq(orderItems.orderId,orders.id)).where(and(gte(orders.createdAt,start),lt(orders.createdAt,end))),
      db.select().from(transactions).where(and(gte(transactions.createdAt,start),lt(transactions.createdAt,end))).orderBy(desc(transactions.createdAt)),
      db.select().from(dailyClosings).where(and(gte(dailyClosings.businessDate,firstDay),lt(dailyClosings.businessDate,nextDay))).orderBy(desc(dailyClosings.businessDate)),
    ]);
    return NextResponse.json({ menu, orders:orderRows, orderItems:lines, transactions:entries, closings },{headers});
  } catch (error) {
    console.error("Month report failed",error);
    return NextResponse.json({error:"Monthly report unavailable. Try again when connected."},{status:503,headers});
  }
}
