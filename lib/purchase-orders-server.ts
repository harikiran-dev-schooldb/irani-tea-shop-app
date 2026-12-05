import {desc,inArray,sql} from "drizzle-orm";
import {getDb} from "@/db";
import {ingredients,purchaseOrders,purchaseOrderLines,purchaseOrderReceipts,purchaseOrderEvents} from "@/db/schema";
import {businessDateKey} from "@/lib/monthly-report";
import {addDays} from "@/lib/smart-business";
import {smartReport} from "@/lib/smart-business-server";
import {isOpenOrder,netSuggestion,type POReport} from "@/lib/purchase-orders";
export async function readPurchaseOrders():Promise<POReport>{
 const db=getDb(),today=businessDateKey(new Date());
 const [active,history,stock,smart,balances,events]=await Promise.all([
 db.select().from(purchaseOrders).where(inArray(purchaseOrders.status,["draft","issued","partial"])).orderBy(desc(purchaseOrders.createdAt)),
 db.select().from(purchaseOrders).where(inArray(purchaseOrders.status,["received","cancelled"])).orderBy(desc(purchaseOrders.createdAt)).limit(100),
 db.select({id:ingredients.id,name:ingredients.name,unit:ingredients.unit,batchTracked:ingredients.batchTracked}).from(ingredients).orderBy(ingredients.name),
 smartReport(addDays(today,-1),today),
 db.execute(sql`with names as (select trim(supplier) as name from ingredient_purchases where trim(supplier)<>'' union select trim(supplier) from supplier_invoices where trim(supplier)<>'' union select supplier from purchase_orders), balances as (select trim(supplier) as name,sum(amount_paise::bigint-paid_paise) as outstanding,sum(case when due_date<${today}::date then amount_paise::bigint-paid_paise else 0 end) as overdue from supplier_invoices group by 1) select names.name,coalesce(balances.outstanding,0) as outstanding,coalesce(balances.overdue,0) as overdue from names left join balances using(name) order by names.name`),
 db.select({id:purchaseOrderEvents.id,orderId:purchaseOrderEvents.orderId,kind:purchaseOrderEvents.kind,createdAt:purchaseOrderEvents.createdAt}).from(purchaseOrderEvents).orderBy(desc(purchaseOrderEvents.createdAt)).limit(100)
 ]);
 const orders=[...active,...history],ids=orders.map(x=>x.id),lines=ids.length?await db.select().from(purchaseOrderLines).where(inArray(purchaseOrderLines.orderId,ids)):[],lineIds=lines.map(l=>l.id);
 const receipts=lineIds.length?await db.select().from(purchaseOrderReceipts).where(inArray(purchaseOrderReceipts.lineId,lineIds)).orderBy(desc(purchaseOrderReceipts.createdAt)):[],statuses=new Map(orders.map(o=>[o.id,o.status]));
 const plans=stock.map(i=>{const p=smart.ingredients.find(x=>x.id===i.id),matching=lines.filter(l=>l.ingredientId===i.id),sum=(filter:(status:string)=>boolean)=>matching.filter(l=>filter(statuses.get(l.orderId)??"")).reduce((n,l)=>n+l.orderedQty-l.receivedQty,0),openQty=sum(isOpenOrder),draftQty=sum(s=>s==="draft"),suggested=p?.plan.suggested??0;return {...i,stock:p?.stock??0,target:p?.plan.required??null,suggested,openQty,draftQty,adjustedSuggestion:netSuggestion(suggested,openQty)};});
 const dateString=(d:Date)=>d.toISOString();
 return {today,orders:orders.map(o=>({...o,createdAt:dateString(o.createdAt)})),lines,receipts:receipts.map(r=>({...r,createdAt:dateString(r.createdAt)})),events:events.map(e=>({...e,createdAt:dateString(e.createdAt)})),ingredients:plans,suppliers:balances.rows.map(b=>({name:String(b.name),outstandingPaise:Number(b.outstanding),overduePaise:Number(b.overdue)}))};
}
