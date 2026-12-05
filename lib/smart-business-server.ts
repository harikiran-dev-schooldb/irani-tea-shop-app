import {eq,sql} from "drizzle-orm";
import {getDb} from "@/db";
import {dailyBusinessSummaries,ingredients,menuItems} from "@/db/schema";
import {businessDateKey} from "@/lib/monthly-report";
import {addDays,dateSeries,forecastDemand,stockPlan,type DailySummary,type DayValue,type SmartReport} from "@/lib/smart-business";
import {dailySummaryQuery,demandQuery} from "@/lib/smart-business-query";
const n=(v:unknown)=>{const value=Number(v??0);if(!Number.isSafeInteger(value))throw Error("Report amount outside supported integer precision");return value;};
type RawDay={date:string;value:number|string;id?:string;waste?:number|string};
function rows(v:unknown):RawDay[]{if(!Array.isArray(v))throw Error("Missing demand aggregates");return v as RawDay[];}
export async function readDailySummary(date:string):Promise<DailySummary>{
 const result=await getDb().execute(dailySummaryQuery(date,addDays(date,1)));
 const r=result.rows[0];if(!r)throw Error("Missing daily summary");
 return {date,grossSales:n(r.grossSales),refunds:n(r.refunds),netSales:n(r.netSales),cashSales:n(r.cashSales),onlineSales:n(r.onlineSales),expenses:n(r.expenses),saleCount:n(r.saleCount),ingredientCostPaise:n(r.ingredientCostPaise),wastagePaise:n(r.wastagePaise),posClosingDifference:r.posClosingDifference===null?null:n(r.posClosingDifference)};
}
export async function archiveDailySummary(date:string){
 const summary=await readDailySummary(date);
 // First successful run wins. Later corrections are visible in the live comparison.
 await getDb().insert(dailyBusinessSummaries).values({businessDate:date,summary}).onConflictDoNothing({target:dailyBusinessSummaries.businessDate});
 return date;
}
export async function smartReport(date:string,asOf=businessDateKey(new Date())):Promise<SmartReport>{
 const db=getDb(),first=addDays(asOf,-28);
 const [raw,products,stock,summary,archives]=await Promise.all([db.execute(demandQuery(first,asOf)),db.select().from(menuItems).where(eq(menuItems.isAvailable,true)).orderBy(menuItems.name),db.select({id:ingredients.id,name:ingredients.name,unit:ingredients.unit,reorderAt:ingredients.reorderAt,stockQty:sql<number>`case when ${ingredients.batchTracked} then coalesce((select sum(b.remaining_qty) from ingredient_batches b where b.ingredient_id=${ingredients.id} and (b.expires_on is null or b.expires_on>=${asOf}::date)),0)::int else ${ingredients.stockQty} end`}).from(ingredients).orderBy(ingredients.name),readDailySummary(date),db.select().from(dailyBusinessSummaries).where(eq(dailyBusinessSummaries.businessDate,date))]);
 const r=raw.rows[0];if(!r)throw Error("Missing demand report");
 const dayRows=rows(r.days),productRows=rows(r.products),usage=rows(r.usage);
 const series=(items:RawDay[],start?:string):DayValue[]=>start?dateSeries(start,asOf,items.map(x=>({date:x.date,value:n(x.value)}))):[];
 const history=series(dayRows,dayRows[0]?.date);
 const sales=forecastDemand(history,asOf);
 const plans=products.map(p=>{const items=productRows.filter(x=>x.id===p.id);const forecast=forecastDemand(series(items,items[0]?.date),asOf);return {id:p.id,name:p.name,stock:p.stockQty,reorderAt:p.lowStockThreshold,forecast,plan:stockPlan(p.stockQty,p.lowStockThreshold,forecast)};});
 const ingredientPlans=stock.map(p=>{const items=usage.filter(x=>x.id===p.id);const forecast=forecastDemand(series(items,items[0]?.date),asOf);return {id:p.id,name:p.name,unit:p.unit,stock:p.stockQty,reorderAt:p.reorderAt,forecast,plan:stockPlan(p.stockQty,p.reorderAt,forecast),wastagePaise:items.reduce((s,x)=>s+n(x.waste),0)};});
 const hours=Array.isArray(r.hours)?(r.hours as {hour:number;count:number;grossSales:number|string}[]).map(x=>({hour:n(x.hour),count:n(x.count),grossSales:n(x.grossSales)})):[];
 const a=archives[0];
 return {asOf,history,sales,products:plans,ingredients:ingredientPlans,hours,summary,archived:a?{summary:a.summary,generatedAt:a.generatedAt.toISOString()}:null};
}
