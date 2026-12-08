
import {and,eq,sql} from "drizzle-orm";
import {getDb} from "@/db";
import {onlineOrders,onlinePaymentIntents} from "@/db/schema";
import {paytmConfig,paytmRequest} from "@/lib/paytm-provider";
import {verifyPaymentBody} from "@/lib/paytm-checksum";
import {sendOrderNotice,sendOwnerOrderAlert} from "@/lib/online-notifications";
type Order=typeof onlineOrders.$inferSelect;
type Payment=typeof onlinePaymentIntents.$inferSelect;
export function onlinePaymentDto(row:Payment){return {state:row.state,qrImage:row.state==="ready"?row.qrImage:null,createdAt:row.createdAt,checkedAt:row.checkedAt};}
export async function checkOnlinePayment(order:Order,payment:Payment){
 const db=getDb(),provider=paytmConfig();
 if(!provider||provider.mode!=="production"||payment.mode!==provider.mode||payment.merchantId!==provider.mid)return {error:"Original approved merchant configuration is required.",status:409};
 if(payment.state==="verified")return {payment:onlinePaymentDto(payment),orderStatus:order.status,status:200};
 if(order.paymentMethod!=="upi"||order.status!=="awaiting_payment")return {error:"Order is no longer awaiting payment. Owner review required.",status:409};
 const claim=new Date();
 const [claimed]=await db.update(onlinePaymentIntents).set({checkedAt:claim}).where(and(eq(onlinePaymentIntents.orderId,order.id),eq(onlinePaymentIntents.state,payment.state),sql`(${onlinePaymentIntents.checkedAt} is null or ${onlinePaymentIntents.checkedAt}<now()-interval '30 seconds')`)).returning();
 if(!claimed)return {payment:onlinePaymentDto(payment),orderStatus:order.status,status:200};
 try{
  const body=await paytmRequest(provider,"/v3/order/status",{mid:provider.mid,orderId:payment.providerOrderId});
  const result=verifyPaymentBody(body,{mid:payment.merchantId,orderId:payment.providerOrderId,amountRupees:order.total});
  if(result.status==="pending"&&(body.resultInfo as {resultStatus?:unknown}|undefined)?.resultStatus!=="TXN_FAILURE")return {payment:onlinePaymentDto(claimed),orderStatus:order.status,status:200};
  if(result.status==="review"||result.status==="pending"){
   await db.update(onlinePaymentIntents).set({state:"review",qrImage:null}).where(and(eq(onlinePaymentIntents.orderId,order.id),eq(onlinePaymentIntents.checkedAt,claim),eq(onlinePaymentIntents.state,claimed.state)));
   return {error:"Payment needs owner review. Do not pay again.",status:409};
  }
  // Guard both records in the same transaction; a changed/cancelled order rolls back verification.
  await db.batch([
   db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${payment.merchantId+":"+result.txnId},0))`),
   db.execute(sql`select 1/(case when not exists(select 1 from paytm_checkout_intents where merchant_id=${payment.merchantId} and txn_id=${result.txnId}) then 1 else 0 end)`),
   db.execute(sql`with changed as (update online_orders set status='pending',updated_at=now() where id=${order.id}::uuid and status='awaiting_payment' and payment_method='upi' and total=${order.total} returning id) select 1/(case when exists(select 1 from changed) then 1 else 0 end)`),
   db.execute(sql`with changed as (update online_payment_intents set state='verified',txn_id=${result.txnId},qr_image=null,checked_at=now() where order_id=${order.id}::uuid and state=${claimed.state} and checked_at=${claim.toISOString()}::timestamptz returning order_id) select 1/(case when exists(select 1 from changed) then 1 else 0 end)`),
  ]);
  return {payment:{...onlinePaymentDto(claimed),state:"verified",qrImage:null},orderStatus:"pending",confirmed:true,status:200};
 }catch{
  return {error:"Payment was not confirmed. Keep the saved reference and check again; do not request another payment.",status:409};
 }
}
export async function notifyConfirmedOrder(order:Order){
 await Promise.allSettled([sendOrderNotice({phone:order.phone,orderId:order.id,status:"payment confirmed",total:order.total}),sendOwnerOrderAlert({phone:order.phone,orderId:order.id,status:order.fulfillment,total:order.total})]);
}
