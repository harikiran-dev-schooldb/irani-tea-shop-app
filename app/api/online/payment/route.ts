import { and,eq,ne,sql } from "drizzle-orm";
import { after } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { onlineOrders,onlinePaymentIntents } from "@/db/schema";
import { paytmConfig,paytmRequest,validQrImage } from "@/lib/paytm-provider";
import { verifyPaymentBody } from "@/lib/paytm-checksum";
import { sendOrderNotice,sendOwnerOrderAlert } from "@/lib/online-notifications";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
function dto(row:typeof onlinePaymentIntents.$inferSelect){return {state:row.state,qrImage:row.state==="ready"?row.qrImage:null,createdAt:row.createdAt,checkedAt:row.checkedAt};}
async function context(request:Request){
 const token=z.string().uuid().safeParse(request.headers.get("x-order-token"));if(!token.success)return null;
 const db=getDb(),[order]=await db.select().from(onlineOrders).where(eq(onlineOrders.id,token.data));return order?{db,order}:null;
}
export async function GET(request:Request){
 try{const c=await context(request);if(!c)return reply({error:"Payment not found."},404);const [payment]=await c.db.select().from(onlinePaymentIntents).where(eq(onlinePaymentIntents.orderId,c.order.id));return reply({enabled:paytmConfig()?.mode==="production",orderStatus:c.order.status,payment:payment?dto(payment):null});}catch{return reply({error:"Payment status unavailable."},503);}
}
export async function POST(request:Request){
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 try{
  const c=await context(request);if(!c)return reply({error:"Payment not found."},404);
  const input=z.object({kind:z.enum(["create","check"])}).parse(await request.json()),provider=paytmConfig();
  if(!provider||provider.mode!=="production")return reply({error:"UPI checkout is unavailable."},503);
  if(c.order.paymentMethod!=="upi"||!['awaiting_payment','pending'].includes(c.order.status))return reply({error:"This order does not require an online payment."},409);
  let [payment]=await c.db.select().from(onlinePaymentIntents).where(eq(onlinePaymentIntents.orderId,c.order.id));
  if(input.kind==="create"){
   if(payment)return reply({payment:dto(payment),orderStatus:c.order.status});
   const providerOrderId=`ONLINE${c.order.id.replaceAll("-","").slice(0,26).toUpperCase()}`;
   [payment]=await c.db.insert(onlinePaymentIntents).values({orderId:c.order.id,merchantId:provider.mid,mode:provider.mode,providerOrderId,state:"creating"}).onConflictDoNothing().returning();
   if(!payment){[payment]=await c.db.select().from(onlinePaymentIntents).where(eq(onlinePaymentIntents.orderId,c.order.id));return reply({payment:payment?dto(payment):null,orderStatus:c.order.status},payment?200:409);}
   try{
    const result=await paytmRequest(provider,"/paymentservices/qr/create",{mid:provider.mid,orderId:providerOrderId,amount:c.order.total.toFixed(2),businessType:"UPI_QR_CODE",posId:provider.posId,imageRequired:true});
    const info=result.resultInfo as {resultStatus?:unknown;resultCode?:unknown}|undefined,qr=validQrImage(result.image);
    if(info?.resultStatus!=="SUCCESS"||info.resultCode!=="QR_0001"||!qr)throw Error("QR unavailable");
    [payment]=await c.db.update(onlinePaymentIntents).set({state:"ready",qrImage:qr}).where(and(eq(onlinePaymentIntents.orderId,c.order.id),eq(onlinePaymentIntents.state,"creating"))).returning();
    return reply({payment:dto(payment),orderStatus:c.order.status});
   }catch{await c.db.update(onlinePaymentIntents).set({state:"review",qrImage:null}).where(eq(onlinePaymentIntents.orderId,c.order.id));return reply({error:"Payment QR was not confirmed. Check this saved order before retrying."},409);}
  }
  if(!payment)return reply({error:"Generate the payment QR first."},409);
  if(payment.state==="verified"||c.order.status==="pending")return reply({payment:dto(payment),orderStatus:"pending"});
  const [claimed]=await c.db.update(onlinePaymentIntents).set({checkedAt:new Date()}).where(and(eq(onlinePaymentIntents.orderId,c.order.id),ne(onlinePaymentIntents.state,"verified"),sql`(${onlinePaymentIntents.checkedAt} is null or ${onlinePaymentIntents.checkedAt}<now()-interval '5 seconds')`)).returning();
  if(!claimed)return reply({payment:dto(payment),orderStatus:c.order.status});
  try{
   const body=await paytmRequest(provider,"/v3/order/status",{mid:provider.mid,orderId:payment.providerOrderId}),result=verifyPaymentBody(body,{mid:provider.mid,orderId:payment.providerOrderId,amountRupees:c.order.total});
   if(result.status==="review"){await c.db.update(onlinePaymentIntents).set({state:"review",qrImage:null}).where(eq(onlinePaymentIntents.orderId,c.order.id));return reply({error:"Payment needs owner review. Do not pay again."},409);}
   if(result.status==="pending")return reply({payment:dto({...payment,checkedAt:new Date()}),orderStatus:c.order.status});
   await c.db.batch([
    c.db.update(onlinePaymentIntents).set({state:"verified",txnId:result.txnId,qrImage:null,checkedAt:new Date()}).where(eq(onlinePaymentIntents.orderId,c.order.id)),
    c.db.update(onlineOrders).set({status:"pending",updatedAt:new Date()}).where(and(eq(onlineOrders.id,c.order.id),eq(onlineOrders.status,"awaiting_payment"))),
   ]);
   after(async()=>{await Promise.allSettled([sendOrderNotice({phone:c.order.phone,orderId:c.order.id,status:"payment confirmed",total:c.order.total}),sendOwnerOrderAlert({phone:c.order.phone,orderId:c.order.id,status:c.order.fulfillment,total:c.order.total})]);});
   return reply({payment:{...dto(payment),state:"verified",qrImage:null},orderStatus:"pending"});
  }catch{return reply({error:"Payment check was not confirmed. Keep this order and check again."},409);}
 }catch{return reply({error:"Payment request could not be confirmed."},400);}
}
