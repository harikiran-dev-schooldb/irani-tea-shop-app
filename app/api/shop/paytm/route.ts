import {and,desc,eq,inArray,ne,sql} from "drizzle-orm";
import {createHash,randomUUID} from "node:crypto";
import {NextResponse} from "next/server";
import {getDb} from "@/db";
import {menuItems,paytmCheckoutIntents,checkoutRequests} from "@/db/schema";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {checkoutIntent,checkoutFingerprint,isUuid} from "@/lib/pos-checkout";
import {paytmConfig,paytmRequest,validQrImage} from "@/lib/paytm-provider";
import {verifyPaymentBody} from "@/lib/paytm-checksum";
export const runtime="nodejs";export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
const openStates=["creating","ready","verified","review"];
async function owner(request:Request){const a=await authorizeShopRequest(request);if(a instanceof NextResponse)return a;return a.role==="owner"?a:fail("Owner access required.",403);}
function dto(p:typeof paytmCheckoutIntents.$inferSelect){
 return {id:p.id,providerOrderId:p.providerOrderId,mode:p.mode,amountRupees:p.amountRupees,state:p.state,createdAt:p.createdAt.toISOString(),checkedAt:p.checkedAt?.toISOString()??null,qrImage:p.state==="ready"&&Date.now()-p.createdAt.getTime()<9*60000?p.qrImage:null,intent:p.intent,txnId:p.txnId};
}
export async function GET(request:Request){
 const a=await owner(request);if(a instanceof NextResponse)return a;
 try{const c=paytmConfig(),db=getDb();const [active,recent,menu]=await Promise.all([db.select().from(paytmCheckoutIntents).where(and(eq(paytmCheckoutIntents.actorId,a.userId),inArray(paytmCheckoutIntents.state,openStates))).limit(1),db.select().from(paytmCheckoutIntents).where(eq(paytmCheckoutIntents.actorId,a.userId)).orderBy(desc(paytmCheckoutIntents.createdAt)).limit(20),db.select({id:menuItems.id,name:menuItems.name,price:menuItems.price,stockQty:menuItems.stockQty}).from(menuItems).where(eq(menuItems.isAvailable,true)).orderBy(menuItems.name)]);
 return NextResponse.json({enabled:!!c,mode:c?.mode??null,active:active[0]?dto(active[0]):null,recent:recent.map(p=>({...dto(p),qrImage:null})),menu:menu.filter(m=>m.stockQty>0&&m.price>0)},{headers});
 }catch(e){console.error("Paytm pilot unavailable",e instanceof Error?e.name:"Database error");return fail("Payment pilot unavailable.",503);}
}
export async function POST(request:Request){
 const a=await owner(request);if(a instanceof NextResponse)return a;
 const c=paytmConfig();if(!c)return fail("Paytm is not enabled with approved credentials.",503);
 let p:Record<string,unknown>;try{const raw:unknown=await request.json();if(!raw||typeof raw!=="object"||Array.isArray(raw))return fail("Invalid request.");p=raw as Record<string,unknown>;}catch{return fail("Invalid request.");}
 const db=getDb();
 try{
 if(p.kind==="create"){
 if(p.confirmed!==true||!Array.isArray(p.items)||p.items.length<1||p.items.length>50)return fail("Review the bill and choose 1–50 items.");
 const qty=new Map<string,number>();
 for(const raw of p.items){if(!raw||typeof raw!=="object"||!isUuid(raw.id)||!Number.isSafeInteger(raw.quantity)||raw.quantity<1||raw.quantity>1000)return fail("Invalid item quantity.");const q=(qty.get(raw.id)??0)+raw.quantity;if(q>1000)return fail("Quantity exceeds limit.");qty.set(raw.id,q);}
 const menu=await db.select().from(menuItems).where(inArray(menuItems.id,[...qty.keys()]));if(menu.length!==qty.size)return fail("Menu changed. Refresh before generating QR.");
 let total=0,itemCount=0;
 for(const m of menu){const q=qty.get(m.id)!;if(!m.isAvailable||m.price<=0||m.stockQty<q)return fail("Insufficient stock or unavailable product.");total+=m.price*q;itemCount+=q;}
 const id=randomUUID(),intent=checkoutIntent({requestId:id,paymentMode:"online",total,itemCount,items:[...qty].map(([id,quantity])=>({id,quantity}))});
 const fingerprint=createHash("sha256").update(checkoutFingerprint(intent)).digest("hex"),providerOrderId="IRN"+id.replaceAll("-","");
 // Reserve a stable ID BEFORE any external request. An uncertain create is never repeated with a new ID.
 const [row]=await db.insert(paytmCheckoutIntents).values({id,actorId:a.userId,merchantId:c.mid,mode:c.mode,providerOrderId,fingerprint,intent:{...intent,paymentMode:"online"},amountRupees:total}).onConflictDoNothing().returning();
 if(!row)return fail("An unresolved payment already exists. Refresh and check it before creating another bill.",409);
 try{const result=await paytmRequest(c,"/paymentservices/qr/create",{mid:c.mid,orderId:providerOrderId,amount:total.toFixed(2),businessType:"UPI_QR_CODE",posId:c.posId,imageRequired:true});const info=result.resultInfo as {resultStatus?:unknown;resultCode?:unknown}|undefined;
 const image=validQrImage(result.image);
 if(info?.resultStatus!=="SUCCESS"||info.resultCode!=="QR_0001"||!image)throw Error("QR creation not confirmed");
 await db.update(paytmCheckoutIntents).set({state:"ready",qrImage:image}).where(and(eq(paytmCheckoutIntents.id,id),eq(paytmCheckoutIntents.state,"creating")));
 }catch{await db.update(paytmCheckoutIntents).set({state:"review"}).where(and(eq(paytmCheckoutIntents.id,id),eq(paytmCheckoutIntents.state,"creating")));return fail("QR not confirmed. The original order reference is saved. Check status; do not generate a replacement payment.",409);}
 const [saved]=await db.select().from(paytmCheckoutIntents).where(eq(paytmCheckoutIntents.id,id));
 return NextResponse.json({payment:dto(saved)},{headers});
 }
 if(p.kind!=="check"||!isUuid(p.id))return fail("Unknown payment operation.");
 const [payment]=await db.select().from(paytmCheckoutIntents).where(and(eq(paytmCheckoutIntents.id,p.id),eq(paytmCheckoutIntents.actorId,a.userId)));
 if(!payment)return fail("Payment not found.",404);
 if(payment.state==="completed"){const [saved]=await db.select({receipt:checkoutRequests.receipt}).from(checkoutRequests).where(eq(checkoutRequests.id,payment.id));return NextResponse.json({payment:dto(payment),receipt:saved?.receipt??null},{headers});}
 if(payment.state==="test-verified")return NextResponse.json({payment:dto(payment)},{headers});
 if(payment.mode!==c.mode||payment.merchantId!==c.mid)return fail("Payment belongs to a different provider environment. Resolve using its original merchant configuration.",409);
 // Throttle concurrent lookups, revoke previous verification while rechecking.
 const [claimed]=await db.update(paytmCheckoutIntents).set({checkedAt:new Date(),state:payment.state==="verified"?"review":payment.state}).where(and(eq(paytmCheckoutIntents.id,payment.id),eq(paytmCheckoutIntents.state,payment.state),sql`(${paytmCheckoutIntents.checkedAt} is null or ${paytmCheckoutIntents.checkedAt}<now()-interval '5 seconds')`)).returning();
 if(!claimed)return fail("Payment is being checked or changed. Refresh and review.",409);
 const body=await paytmRequest(c,"/v3/order/status",{mid:c.mid,orderId:payment.providerOrderId});
 const result=verifyPaymentBody(body,{mid:c.mid,orderId:payment.providerOrderId,amountRupees:payment.amountRupees});
 // Only signed exact successful responses permit financial completion. Failure or no-record may be ambiguous; preserve for review.
 if(result.status==="verified"){
 await db.batch([
 db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${payment.merchantId+":"+result.txnId},0))`),
 db.execute(sql`select 1/(case when not exists(select 1 from online_payment_intents where merchant_id=${payment.merchantId} and txn_id=${result.txnId}) then 1 else 0 end)`),
 db.update(paytmCheckoutIntents).set({state:c.mode==="staging"?"test-verified":"verified",txnId:result.txnId,qrImage:null,checkedAt:new Date()}).where(and(eq(paytmCheckoutIntents.id,payment.id),ne(paytmCheckoutIntents.state,"completed"))),
 ]);
 }else if(result.status==="review"){await db.update(paytmCheckoutIntents).set({state:"review",qrImage:null}).where(and(eq(paytmCheckoutIntents.id,payment.id),ne(paytmCheckoutIntents.state,"completed")));}
 const [saved]=await db.select().from(paytmCheckoutIntents).where(eq(paytmCheckoutIntents.id,payment.id));
 return NextResponse.json({payment:dto(saved)},{headers});
 }catch(e){console.error("Paytm pilot operation not confirmed",e instanceof Error?e.name:"Provider error");return fail("Payment operation not confirmed. Refresh the saved reference and check status before accepting another payment.",409);}
}
