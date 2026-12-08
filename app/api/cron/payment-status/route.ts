
import {timingSafeEqual} from "node:crypto";
import {NextResponse} from "next/server";
import {and,asc,eq,inArray,sql} from "drizzle-orm";
import {getDb} from "@/db";
import {onlineOrders,onlinePaymentIntents} from "@/db/schema";
import {paytmConfig} from "@/lib/paytm-provider";
import {checkOnlinePayment,notifyConfirmedOrder} from "@/lib/online-payment-check";
export const runtime="nodejs";export const dynamic="force-dynamic";export const maxDuration=60;
const headers={"Cache-Control":"no-store"};
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers});
export async function GET(request:Request){
 const secret=process.env.CRON_SECRET;
 if(!secret||secret.length<32)return reply({error:"Scheduler not configured."},503);
 const expected=Buffer.from("Bearer "+secret),actual=Buffer.from(request.headers.get("authorization")??"");
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return reply({error:"Unauthorized"},401);
 const c=paytmConfig();
 if(process.env.PAYTM_AUTO_RECHECK_ENABLED!=="true"||!c||c.mode!=="production")return reply({enabled:false});
 try{
 const db=getDb(),rows=await db.select({order:onlineOrders,payment:onlinePaymentIntents}).from(onlinePaymentIntents).innerJoin(onlineOrders,eq(onlineOrders.id,onlinePaymentIntents.orderId)).where(and(eq(onlineOrders.status,"awaiting_payment"),eq(onlineOrders.paymentMethod,"upi"),eq(onlinePaymentIntents.merchantId,c.mid),eq(onlinePaymentIntents.mode,"production"),inArray(onlinePaymentIntents.state,["ready","creating"]),sql`(${onlinePaymentIntents.checkedAt} is null or ${onlinePaymentIntents.checkedAt}<now()-interval '2 minutes')`)).orderBy(asc(onlinePaymentIntents.createdAt)).limit(3);
 let confirmed=0,needsReview=0;
 for(const row of rows){const result=await checkOnlinePayment(row.order,row.payment);if(result.confirmed){confirmed++;await notifyConfirmedOrder(row.order);}else if(result.error)needsReview++;}
 return reply({enabled:true,checked:rows.length,confirmed,needsReview});
 }catch(e){console.error("payment scheduler unavailable",e instanceof Error?e.name:"error");return reply({error:"Payment status check unavailable."},503);}
}
