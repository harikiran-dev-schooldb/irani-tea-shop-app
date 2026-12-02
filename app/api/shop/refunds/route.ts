import {and,desc,eq,gte,lt,sql} from "drizzle-orm";
import {randomUUID} from "node:crypto";
import {NextResponse} from "next/server";
import {getDb} from "@/db";
import {orders,orderRefunds,checkoutRequests} from "@/db/schema";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {monthBounds,monthKey} from "@/lib/monthly-report";
import {validateRefundInput} from "@/lib/refunds";
import {refundQuery,canRestockSql} from "@/lib/refund-query";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
async function owner(request:Request){const auth=await authorizeShopRequest(request);if(auth instanceof NextResponse)return auth;return auth.role==="owner"?auth:fail("Owner access required.",403);}
export async function GET(request:Request){
 const auth=await owner(request);if(auth instanceof NextResponse)return auth;
 const url=new URL(request.url);
 try{
 const db=getDb(),raw=url.searchParams.get("orderNo");
 if(raw!==null){
   if(!/^\d{1,10}$/.test(raw)||Number(raw)<=0||Number(raw)>2147483647)return fail("Choose a valid receipt number.");
   const [found]=await db.select({orderId:orders.id,receipt:checkoutRequests.receipt}).from(orders).innerJoin(checkoutRequests,eq(orders.id,checkoutRequests.orderId)).where(eq(orders.orderNo,Number(raw)));
   if(!found)return fail("No protected POS receipt found for this number.",404);
   const [refund]=await db.select().from(orderRefunds).where(eq(orderRefunds.orderId,found.orderId));
   const eligibility=await db.execute(sql`select ${canRestockSql} as "canRestock",(
     select count(*)=1 and coalesce(bool_and(t.type='sale' and t.amount=o.total and t.amount>0 and t.payment_mode=${found.receipt.paymentMode}),false)
     from transactions t where t.order_id=o.id
   ) as eligible from orders o where o.id=${found.orderId}::uuid and o.total=${found.receipt.total}`);
   const flags=eligibility.rows[0];
   return NextResponse.json({...found,refund:refund??null,eligible:!refund&&flags?.eligible===true,canRestock:flags?.canRestock===true},{headers});
 }
 let bounds:ReturnType<typeof monthBounds>;
 try{bounds=monthBounds(url.searchParams.get("month")??monthKey(new Date()));}catch{return fail("Choose a valid month.");}
 const rows=await db.select({refund:orderRefunds,orderNo:orders.orderNo}).from(orderRefunds).innerJoin(orders,eq(orders.id,orderRefunds.orderId)).where(and(gte(orderRefunds.createdAt,bounds.start),lt(orderRefunds.createdAt,bounds.end))).orderBy(desc(orderRefunds.createdAt));
 return NextResponse.json({refunds:rows.map(r=>({...r.refund,orderNo:r.orderNo}))},{headers});
 }catch(error){console.error("Refund read failed",error);return fail("Refunds unavailable. Apply migration 0008 and retry.",503);}
}
export async function POST(request:Request){
 const auth=await owner(request);if(auth instanceof NextResponse)return auth;
 let input:ReturnType<typeof validateRefundInput>;
 try{const raw:unknown=await request.json();if(!raw||typeof raw!=="object"||Array.isArray(raw))return fail("Invalid refund.");input=validateRefundInput(raw as Record<string,unknown>);}catch(error){return fail(error instanceof Error?error.message:"Invalid refund.");}
 try{
 const db=getDb();
 await db.execute(refundQuery({...input,id:randomUUID(),actorId:auth.userId}));
 const [record]=await db.select().from(orderRefunds).where(eq(orderRefunds.orderId,input.orderId));
 if(!record)return fail("Receipt cannot be refunded with these details or stock-return selection. Recheck the bill; do not refund twice.",409);
 const same=record.amount===input.amount&&record.paymentMode===input.paymentMode&&record.reason===input.reason&&record.reference===input.reference&&record.restocked===input.restock;
 if(!same)return fail("This receipt already has a recorded refund. Check its history; do not pay again.",409);
 return NextResponse.json({refund:record},{headers});
 }catch(error){console.error("Refund write failed",error);return fail("Refund record not confirmed. Look up the same receipt before retrying; do not return money again.",503);}
}
