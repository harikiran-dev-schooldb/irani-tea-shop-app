import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { menuItems,onlineOrders,onlineShopSettings } from "@/db/schema";
import { authorizeShopRequest } from "@/lib/shop-auth";
import { transitions } from "@/lib/online-ordering";
import { after } from "next/server";
import { readOnlineSettings,validWindows } from "@/lib/online-settings";
import { orderNoticesConfigured,sendOrderNotice } from "@/lib/online-notifications";
export const dynamic = "force-dynamic";
const reply = (body: unknown, status=200) => NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request: Request) {
  const auth=await authorizeShopRequest(request);
  if(auth instanceof NextResponse) return auth;
  if(auth.role==="cashier")return reply({error:"Manager access required."},403);
  try {
    const db=getDb(),[orders,settings,menu]=await Promise.all([db.select().from(onlineOrders).orderBy(desc(onlineOrders.createdAt)).limit(500),readOnlineSettings(),db.select({id:menuItems.id,name:menuItems.name,isAvailable:menuItems.isAvailable,stockQty:menuItems.stockQty}).from(menuItems).orderBy(menuItems.name)]);
    const since=Date.now()-30*86400000,recent=orders.filter(o=>o.createdAt.getTime()>=since),completed=recent.filter(o=>o.status==="completed"),cancelled=recent.filter(o=>o.status==="cancelled"),finished=[...completed,...cancelled];
    const lead=completed.filter(o=>o.estimatedReadyAt).map(o=>(o.updatedAt.getTime()-o.createdAt.getTime())/60000);
    return reply({orders,settings,menu,notifications:orderNoticesConfigured(),analytics:{requests:recent.length,completed:completed.length,cancelled:cancelled.length,revenue:completed.reduce((n,o)=>n+o.total,0),conversion:finished.length?Math.round(completed.length/finished.length*100):0,averageMinutes:lead.length?Math.round(lead.reduce((a,b)=>a+b,0)/lead.length):null}});
  }
  catch {return reply({error:"Order inbox unavailable. Apply the online-order migration."},503);}
}
export async function PATCH(request: Request) {
  const auth=await authorizeShopRequest(request);
  if(auth instanceof NextResponse) return auth;
  if(auth.role==="cashier")return reply({error:"Manager access required."},403);
  try {
    const raw=await request.json();
    const settingsInput=z.object({kind:z.literal("settings"),acceptingOrders:z.boolean(),deliveryEnabled:z.boolean(),prepMinutes:z.number().int().min(5).max(180),windows:z.unknown()}).safeParse(raw);
    const itemInput=z.object({kind:z.literal("item"),id:z.string().uuid(),isAvailable:z.boolean()}).safeParse(raw);
    const db=getDb();
    if(settingsInput.success){if(auth.role!=="owner")return reply({error:"Owner access required."},403);if(!validWindows(settingsInput.data.windows))return reply({error:"Enter valid opening windows."},400);const {acceptingOrders,deliveryEnabled,prepMinutes}=settingsInput.data;await db.insert(onlineShopSettings).values({id:"primary",acceptingOrders,deliveryEnabled,prepMinutes,windows:settingsInput.data.windows,updatedAt:new Date()}).onConflictDoUpdate({target:onlineShopSettings.id,set:{acceptingOrders,deliveryEnabled,prepMinutes,windows:settingsInput.data.windows,updatedAt:new Date()}});return reply({ok:true});}
    if(itemInput.success){await db.update(menuItems).set({isAvailable:itemInput.data.isAvailable}).where(eq(menuItems.id,itemInput.data.id));return reply({ok:true});}
    const p=z.object({id:z.string().uuid(),status:z.string().max(30),estimateMinutes:z.number().int().min(5).max(180).optional()}).parse(raw);
    const [row]=await db.select().from(onlineOrders).where(eq(onlineOrders.id,p.id));
    if(!row || !transitions[row.status]?.includes(p.status) || (p.status==="out_for_delivery" && row.fulfillment!=="delivery")) return reply({error:"Invalid order transition."},409);
    if(row.status==="awaiting_payment"&&p.status==="pending")return reply({error:"UPI payment must be confirmed by the payment provider."},409);
    if(p.status==="cancelled"&&row.paymentMethod==="upi"&&row.status!=="awaiting_payment")return reply({error:"A verified UPI order requires the owner refund workflow before cancellation."},409);
    const estimatedReadyAt=p.status==="accepted"?new Date(Math.max(Date.now()+(p.estimateMinutes??(await readOnlineSettings()).prepMinutes)*60000,row.scheduledFor?.getTime()??0)):row.estimatedReadyAt;
    const [updated]=await db.update(onlineOrders).set({status:p.status,estimatedReadyAt,updatedAt:new Date()}).where(and(eq(onlineOrders.id,p.id),eq(onlineOrders.status,row.status))).returning({id:onlineOrders.id});
    if(updated)after(()=>sendOrderNotice({phone:row.phone,orderId:row.id,status:p.status,total:row.total}));
    return updated?reply({ok:true}):reply({error:"Order changed. Refresh."},409);
  } catch {return reply({error:"Could not update order."},400);}
}
