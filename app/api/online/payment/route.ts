import { and,eq } from "drizzle-orm";
import { after } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { onlineOrders,onlinePaymentIntents } from "@/db/schema";
import { paytmConfig,paytmRequest,validQrImage } from "@/lib/paytm-provider";
import { checkOnlinePayment,notifyConfirmedOrder,onlinePaymentDto as dto } from "@/lib/online-payment-check";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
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
   if(c.order.status!=="awaiting_payment")return reply({error:"This order is already confirmed."},409);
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
  const result=await checkOnlinePayment(c.order,payment);
  if(result.confirmed)after(()=>notifyConfirmedOrder(c.order));
  return reply(result,result.status);
 }catch{return reply({error:"Payment request could not be confirmed."},400);}
}
