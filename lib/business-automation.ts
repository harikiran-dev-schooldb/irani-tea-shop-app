
import {sql} from "drizzle-orm";
import {getDb} from "@/db";
import {smartReport} from "@/lib/smart-business-server";
import {addDays} from "@/lib/smart-business";
export async function businessSnapshot(today:string){
 const report=await smartReport(addDays(today,-1),today);
 const db=getDb();
 const result=await db.execute(sql`select (select count(*)::int from online_orders where status='awaiting_payment') as "pendingPayments",(select count(*)::int from online_orders where status='pending') as "newOrders",(select count(*)::int from ingredients) as ingredients,(select count(distinct menu_item_id)::int from recipe_ingredients) as recipes,(select count(*)::int from menu_items) as menu,(select count(*)::int from ingredient_batches where remaining_qty>0 and expires_on<=${today}::date+3) as "expiryAlerts",(select status from daily_report_deliveries order by business_date desc limit 1) as "lastDelivery",(select max(created_at)::text from drizzle.__drizzle_migrations) as migration`);
 const meta=result.rows[0]??{};
 const batch=await db.execute(sql`select id from ingredients where batch_tracked`);
 const tracked=new Set(batch.rows.map(r=>String(r.id)));
 return {date:today,yesterday:report.summary,forecast:report.sales.days,historyDays:report.sales.historyDays,forecastError:report.sales.wape,stock:report.ingredients.filter(x=>!tracked.has(x.id)&&x.plan.suggested>0).map(x=>({name:x.name,unit:x.unit,onHand:x.stock,suggested:x.plan.suggested,basis:x.plan.required===null?"reorder-level only":"forecast and reorder level"})).slice(0,100),batchItemsExcluded:tracked.size,meta};
}
export async function archiveBusinessAutomation(date:string){
 const snapshot=await businessSnapshot(date);
 await getDb().execute(sql`insert into business_automation_runs(business_date,snapshot) values(${date}::date,${JSON.stringify(snapshot)}::jsonb) on conflict(business_date) do nothing`);
 return snapshot;
}
