
import {NextResponse,after} from "next/server";
import {sql,eq} from "drizzle-orm";
import {getDb} from "@/db";
import {onlineOrders,onlinePaymentIntents} from "@/db/schema";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {businessDateKey,monthBounds} from "@/lib/monthly-report";
import {validId} from "@/lib/operations-upgrade";
import {setupMigration} from "@/lib/business-setup";
import {paytmConfig} from "@/lib/paytm-provider";
import {whatsappConfigured} from "@/lib/whatsapp-daily-report";
import {checkOnlinePayment,notifyConfirmedOrder} from "@/lib/online-payment-check";
export const runtime="nodejs";export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers});
export async function GET(request:Request){
 const auth=await authorizeShopRequest(request);if(auth instanceof NextResponse)return auth;if(auth.role==="cashier")return reply({error:"Manager access required."},403);
 try{
 const db=getDb(),today=businessDateKey(new Date()),b=monthBounds(today.slice(0,7)),start=b.start.toISOString(),end=b.end.toISOString();
 const [alerts,products]=await Promise.all([
 db.execute(sql`
 select 'online' as id,'New online orders' as label,count(*)::int as count from online_orders where status='pending'
 union all select 'inventory','Low usable stock',count(*)::int from ingredients i where (case when i.batch_tracked then coalesce((select sum(remaining_qty) from ingredient_batches b where b.ingredient_id=i.id and (expires_on is null or expires_on>=${today}::date)),0) else i.stock_qty end)<=i.reorder_at
 union all select 'batches','Expired or expiring in 3 days',count(*)::int from ingredient_batches where remaining_qty>0 and expires_on<=${today}::date+3
 union all select 'menu','Products low on stock',count(*)::int from menu_items where is_available and stock_qty<=low_stock_threshold
 union all select 'profit','Menu items missing recipe costs',count(*)::int from menu_items m where not exists(select 1 from recipe_ingredients r where r.menu_item_id=m.id) or exists(select 1 from recipe_ingredients r join ingredients i on i.id=r.ingredient_id where r.menu_item_id=m.id and (i.unit_cost_paise<=0 or i.batch_tracked))
 `),
 db.execute(sql`
 with recipe as (select m.id,m.name,m.price::bigint*100 as price,count(r.id)::int as lines,count(r.id) filter(where i.unit_cost_paise<=0 or i.batch_tracked)::int as unknown,coalesce(sum(r.quantity::bigint*i.unit_cost_paise),0) as cost from menu_items m left join recipe_ingredients r on r.menu_item_id=m.id left join ingredients i on i.id=r.ingredient_id group by m.id),
 sold as (select oi.menu_item_id as id,sum(oi.quantity)::bigint as units,coalesce(sum(oi.quantity) filter(where oi.recipe_cost_paise is not null),0)::bigint as "costedUnits",coalesce(sum(oi.quantity::bigint*oi.unit_price*100) filter(where oi.recipe_cost_paise is not null),0)::bigint as "costedRevenue",coalesce(sum(oi.recipe_cost_paise),0)::bigint as "historicalCost" from order_items oi join orders o on o.id=oi.order_id where o.created_at>=${start}::timestamptz and o.created_at<${end}::timestamptz and exists(select 1 from transactions t where t.order_id=o.id and t.type='sale' and t.amount>0) and not exists(select 1 from order_refunds f where f.order_id=o.id) group by oi.menu_item_id)
 select r.id,r.name,r.price::float8 as "pricePaise",case when r.lines=0 or r.unknown>0 then null else r.cost::float8 end as "recipeCostPaise",coalesce(s.units,0)::float8 as units,coalesce(s."costedUnits",0)::float8 as "costedUnits",coalesce(s."costedRevenue",0)::float8 as "costedRevenue",coalesce(s."historicalCost",0)::float8 as "historicalCost" from recipe r left join sold s using(id) order by name
 `)
 ]);
 let owner=null;
 if(auth.role==="owner"){
 const [extra,payments,health]=await Promise.all([
 db.execute(sql`select 'finance' as id,'Supplier invoices due within 7 days' as label,count(*)::int as count from supplier_invoices where paid_paise<amount_paise and due_date<=${today}::date+7
 union all select 'purchase-orders','Overdue purchase deliveries',count(*)::int from purchase_orders where status in ('issued','partial') and expected_on<${today}::date
 union all select 'payments','Online payments awaiting confirmation',count(*)::int from online_orders where status='awaiting_payment'
 union all select 'payments','Counter payments needing review',count(*)::int from paytm_checkout_intents where state in ('review','creating','ready','verified') and mode='production'
 union all select 'reconciliation','Unmatched online receipts this month',count(*)::int from transactions t where t.type='sale' and payment_mode='online' and amount>0 and created_at>=${start}::timestamptz and created_at<${end}::timestamptz and not exists(select 1 from reconciliation_links l where l.sale_id=t.id)`),
 db.execute(sql`select o.id,o.total,o.status,p.state,p.created_at as "createdAt",p.checked_at as "checkedAt" from online_payment_intents p join online_orders o on o.id=p.order_id where p.state in ('creating','ready','review','failed') and o.status='awaiting_payment' order by p.created_at desc limit 50`),
 db.execute(sql`select (select max(created_at)::text from drizzle.__drizzle_migrations) as migration,(select max(business_date)::text from daily_business_summaries) as "lastSummary",(select status from daily_report_deliveries order by business_date desc limit 1) as "lastDelivery",(select max(business_date)::text from daily_report_deliveries) as "lastDeliveryDate"`)
 ]);
 const h=health.rows[0];owner={payments:payments.rows,health:{migration:Number(h?.migration??0),migrationReady:Number(h?.migration??0)>=setupMigration,lastSummary:h?.lastSummary??null,lastDelivery:h?.lastDelivery??null,lastDeliveryDate:h?.lastDeliveryDate??null,paytmMode:paytmConfig()?.mode??null,whatsappConfigured:whatsappConfigured(),commit:process.env.VERCEL_GIT_COMMIT_SHA??null}};alerts.rows.push(...extra.rows);
 }
 return reply({date:today,alerts:alerts.rows,products:products.rows,owner});
 }catch(e){console.error("operations dashboard unavailable",e instanceof Error?e.name:"error");return reply({error:"Operations centre unavailable. Verify migration 0020."},503);}
}
export async function POST(request:Request){
 const auth=await authorizeShopRequest(request);if(auth instanceof NextResponse)return auth;if(auth.role!=="owner")return reply({error:"Owner access required."},403);
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 try{const raw=await request.text();if(raw.length>500)return reply({error:"Request too large."},413);const p=JSON.parse(raw) as {id?:unknown};if(!validId(p.id))return reply({error:"Invalid payment reference."},400);
 const db=getDb(),[order]=await db.select().from(onlineOrders).where(eq(onlineOrders.id,p.id)),[payment]=await db.select().from(onlinePaymentIntents).where(eq(onlinePaymentIntents.orderId,p.id));if(!order||!payment)return reply({error:"Saved payment not found."},404);
 const result=await checkOnlinePayment(order,payment);if(result.confirmed)after(()=>notifyConfirmedOrder(order));return reply(result,result.status);
 }catch{return reply({error:"Payment status not confirmed."},409);}
}
