import { and, eq, inArray,sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { validProof } from "@/lib/customer-verification";
import { getDb } from "@/db";
import { customerAccounts, menuItems, onlineOrders } from "@/db/schema";
import { attachCustomerSession, createCustomerSession, customerSession } from "@/lib/customer-account";
import { onlineEnabled, deliveryFee, deliveryMinimum, orderInput } from "@/lib/online-ordering";
import { paytmConfig } from "@/lib/paytm-provider";
import { acceptedSlot, readOnlineSettings } from "@/lib/online-settings";
import { after } from "next/server";
import { sendOrderNotice,sendOwnerOrderAlert } from "@/lib/online-notifications";
export const dynamic = "force-dynamic";
const reply = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  const token = z.string().uuid().safeParse(request.headers.get("x-order-token"));
  if (!token.success) return reply({ error: "Invalid tracking code." }, 400);
  try {
    const [row] = await getDb().select({ id: onlineOrders.id, status: onlineOrders.status, total: onlineOrders.total, fulfillment: onlineOrders.fulfillment,scheduledFor:onlineOrders.scheduledFor,estimatedReadyAt:onlineOrders.estimatedReadyAt,paymentMethod:onlineOrders.paymentMethod,lines:onlineOrders.lines, updatedAt: onlineOrders.updatedAt }).from(onlineOrders).where(eq(onlineOrders.id, token.data));
    return row ? reply(row) : reply({ error: "Order not found." }, 404);
  } catch { return reply({ error: "Tracking unavailable." }, 503); }
}
export async function POST(request: Request) {
  if (!onlineEnabled()) return reply({ error: "Online ordering is currently closed." }, 503);
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply({ error: "Invalid origin." }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "JSON required." }, 415);
  try {
    const raw = await request.text();
    if (raw.length > 10000) return reply({ error: "Request too large." }, 413);
    const parsed = orderInput.safeParse(JSON.parse(raw));
    if (!parsed.success) return reply({ error: "Check your name, phone and order quantities." }, 400);
    const p = parsed.data, db = getDb(),settings=await readOnlineSettings(),session=await customerSession(request);
    if(!settings.acceptingOrders)return reply({error:"Online ordering is temporarily paused."},503);
    const signedIn=session?.account.phone===p.phone;
    if (!signedIn&&!validProof(p.phone,p.id,p.proof)) return reply({error:"Verify your mobile number before placing an order."},403);
    const accountForOrder=async()=>{
      const [known]=await db.select().from(customerAccounts).where(eq(customerAccounts.phone,p.phone));
      const id=known?.id??randomUUID(),now=new Date();
      const [account]=await db.insert(customerAccounts).values({id,phone:p.phone,name:p.customer,address:p.fulfillment==="delivery"?p.address:"",updatedAt:now,lastSeenAt:now}).onConflictDoUpdate({target:customerAccounts.phone,set:{
        name:p.customer,address:p.fulfillment==="delivery"?p.address:sql`${customerAccounts.address}`,updatedAt:now,lastSeenAt:now,
      }}).returning();
      return account;
    };
    const accountReply=async(row:typeof onlineOrders.$inferSelect|{id:string;status:string;total:number},account:typeof customerAccounts.$inferSelect,status=200)=>{
      const response=reply({id:row.id,status:row.status,total:row.total,account:{id:account.id,phone:account.phone,name:account.name,address:account.address}},status);
      return signedIn?response:attachCustomerSession(response,await createCustomerSession(account.id),true);
    };
    const [existing] = await db.select().from(onlineOrders).where(eq(onlineOrders.id,p.id));
    const same=(row:typeof onlineOrders.$inferSelect)=>row.phone===p.phone&&row.customer===p.customer&&row.fulfillment===p.fulfillment&&row.address===(p.fulfillment==="delivery"?p.address:"")&&row.total===p.total&&row.paymentMethod===p.paymentMethod&&row.lines.length===p.items.length&&p.items.every(item=>row.lines.some(line=>line.id===item.id&&line.quantity===item.quantity));
    if(existing){
      if(!same(existing))return reply({error:"This tracking code belongs to another checkout. Check the original order."},409);
      const account=await accountForOrder();
      if(existing.customerAccountId!==account.id)await db.update(onlineOrders).set({customerAccountId:account.id}).where(eq(onlineOrders.id,existing.id));
      return accountReply(existing,account);
    }
    if (p.fulfillment === "delivery" && (!settings.deliveryEnabled || p.address.length < 10)) return reply({ error: "Delivery is unavailable or address is incomplete." }, 400);
    const scheduledFor=acceptedSlot(settings,p.scheduledFor);if(scheduledFor===undefined)return reply({error:"Choose an available pickup or delivery time."},409);
    if(p.paymentMethod==="upi"&&paytmConfig()?.mode!=="production")return reply({error:"Online UPI payment is not available yet. Choose pay at shop."},409);
    await db.update(onlineOrders).set({status:"cancelled",updatedAt:new Date()}).where(and(eq(onlineOrders.phone,p.phone),eq(onlineOrders.status,"awaiting_payment"),sql`${onlineOrders.createdAt}<now()-interval '15 minutes'`));
    const ids = p.items.map(i => i.id);
    if (new Set(ids).size !== ids.length) return reply({ error: "Duplicate item." }, 400);
    const menu = await db.select().from(menuItems).where(and(inArray(menuItems.id, ids), eq(menuItems.isAvailable,true)));
    const lines = p.items.map(i => {
      const m = menu.find(x => x.id === i.id);
      return m && m.stockQty >= i.quantity && m.price > 0 ? { id: m.id, name: m.name, quantity: i.quantity, unitPrice: m.price } : null;
    });
    if (lines.some(i => i === null)) return reply({ error: "An item is no longer available. Refresh the menu." }, 409);
    const verified = lines.filter(i => i !== null);
    const subtotal = verified.reduce((n,i)=>n+i.quantity*i.unitPrice,0);
    const fee = p.fulfillment === "delivery" ? deliveryFee() : 0;
    if (p.fulfillment === "delivery" && subtotal < deliveryMinimum()) return reply({ error: "Delivery minimum not met." }, 400);
    if (subtotal + fee !== p.total || p.total > 10000) return reply({ error: "Price changed. Refresh the menu." }, 409);
    const initialStatus=p.paymentMethod==="upi"?"awaiting_payment":"pending";
    const account=await accountForOrder();
    const [created] = await db.insert(onlineOrders).values({ id:p.id, customerAccountId:account.id,customer:p.customer, phone:p.phone, address:p.fulfillment==="delivery"?p.address:"", fulfillment:p.fulfillment, lines:verified, subtotal, deliveryFee:fee, total:p.total,scheduledFor,paymentMethod:p.paymentMethod,loyaltyCode:p.loyaltyCode,status:initialStatus }).onConflictDoNothing().returning({ id:onlineOrders.id,status:onlineOrders.status,total:onlineOrders.total });
    if (created){if(initialStatus==="pending")after(async()=>{await Promise.allSettled([sendOrderNotice({...created,phone:p.phone,orderId:created.id,status:"received",total:created.total}),sendOwnerOrderAlert({...created,phone:p.phone,orderId:created.id,status:p.fulfillment,total:created.total})]);});return accountReply(created,account,201);}
    const [retry] = await db.select().from(onlineOrders).where(eq(onlineOrders.id,p.id));
    if(retry&&same(retry))return accountReply(retry,account);
    return reply({error:"An active order already exists for this phone number. Contact the shop."},409);
  } catch { return reply({ error: "Could not submit the order. Retry using the same checkout." }, 503); }
}
