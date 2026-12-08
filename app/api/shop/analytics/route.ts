import { and, eq, gte, lt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { transactions, orders, orderItems, ingredients, ingredientMovements, ingredientPurchases, dailyClosings } from "@/db/schema";
import { authorizeShopRequest } from "@/lib/shop-auth";
import { businessDateKey } from "@/lib/monthly-report";
import { forecastStock, type AnnualMonth, type AnnualReport } from "@/lib/business-analytics";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const n=(value:unknown)=>Number(value??0);
export async function GET(request:Request){
  const auth=await authorizeShopRequest(request);
  if(auth instanceof NextResponse)return auth;
  if(auth.role==="cashier")return NextResponse.json({error:"Manager access required."},{status:403});
  const today=businessDateKey(new Date());
  const currentYear=Number(today.slice(0,4));
  const year=Number(new URL(request.url).searchParams.get("year")??currentYear);
  if(!Number.isInteger(year)||year<2000||year>currentYear)return NextResponse.json({error:"Choose a valid year."},{status:400,headers});
  try{
    const db=getDb();
    const first=year+"-01-01",next=(year+1)+"-01-01";
    const start=new Date(first+"T00:00:00+05:30"),end=new Date(next+"T00:00:00+05:30");
    const forecastEnd=new Date(today+"T00:00:00+05:30"),forecastStart=new Date(forecastEnd.getTime()-28*86400000);
    const tm=sql<string>`to_char(${transactions.createdAt} AT TIME ZONE 'Asia/Kolkata','YYYY-MM')`;
    const om=sql<string>`to_char(${orders.createdAt} AT TIME ZONE 'Asia/Kolkata','YYYY-MM')`;
    const mm=sql<string>`to_char(${ingredientMovements.createdAt} AT TIME ZONE 'Asia/Kolkata','YYYY-MM')`;
    const pm=sql<string>`to_char(${ingredientPurchases.createdAt} AT TIME ZONE 'Asia/Kolkata','YYYY-MM')`;
    const hour=sql<number>`extract(hour from ${transactions.createdAt} AT TIME ZONE 'Asia/Kolkata')::integer`;
    const [sales,orderCounts,costs,purchases,byHour,products,suppliers,stock,usage,closed]=await Promise.all([
      db.select({month:tm,type:transactions.type,mode:transactions.paymentMode,amount:sql<string>`sum(${transactions.amount})`,count:sql<number>`count(*) filter (where ${transactions.amount}>0)::int`}).from(transactions).where(and(gte(transactions.createdAt,start),lt(transactions.createdAt,end),eq(transactions.stockReceipt,false))).groupBy(tm,transactions.type,transactions.paymentMode),
      db.select({month:om,count:sql<number>`count(*)::int`}).from(orders).where(and(gte(orders.createdAt,start),lt(orders.createdAt,end))).groupBy(om),
      db.select({month:mm,reason:ingredientMovements.reason,cost:sql<string>`sum(-${ingredientMovements.quantityChange}::bigint*${ingredientMovements.unitCostPaise})`}).from(ingredientMovements).where(and(gte(ingredientMovements.createdAt,start),lt(ingredientMovements.createdAt,end))).groupBy(mm,ingredientMovements.reason),
      db.select({month:pm,cost:sql<string>`sum(${ingredientPurchases.totalCostPaise})`}).from(ingredientPurchases).where(and(gte(ingredientPurchases.createdAt,start),lt(ingredientPurchases.createdAt,end))).groupBy(pm),
      db.select({hour,sales:sql<string>`sum(${transactions.amount})`,count:sql<number>`count(*)::int`}).from(transactions).where(and(eq(transactions.type,"sale"),sql`${transactions.amount}>0`,gte(transactions.createdAt,start),lt(transactions.createdAt,end))).groupBy(hour),
      db.select({name:orderItems.name,quantity:sql<string>`sum(${orderItems.quantity})`,revenue:sql<string>`sum(${orderItems.quantity}::bigint*${orderItems.unitPrice})`}).from(orderItems).innerJoin(orders,eq(orders.id,orderItems.orderId)).where(and(gte(orders.createdAt,start),lt(orders.createdAt,end))).groupBy(orderItems.name).orderBy(sql`sum(${orderItems.quantity}::bigint*${orderItems.unitPrice}) desc`).limit(20),
      db.select({name:ingredientPurchases.supplier,total:sql<string>`sum(${ingredientPurchases.totalCostPaise})`,count:sql<number>`count(*)::int`}).from(ingredientPurchases).where(and(gte(ingredientPurchases.createdAt,start),lt(ingredientPurchases.createdAt,end))).groupBy(ingredientPurchases.supplier).orderBy(sql`sum(${ingredientPurchases.totalCostPaise}) desc`),
      db.select().from(ingredients).orderBy(ingredients.name),
      db.select({id:ingredientMovements.ingredientId,used:sql<string>`sum(-${ingredientMovements.quantityChange}::bigint)`}).from(ingredientMovements).where(and(eq(ingredientMovements.reason,"consumption"),gte(ingredientMovements.createdAt,forecastStart),lt(ingredientMovements.createdAt,forecastEnd))).groupBy(ingredientMovements.ingredientId),
      db.select({count:sql<number>`count(*)::int`,difference:sql<string>`sum(${dailyClosings.difference})`,shortage:sql<string>`sum(case when ${dailyClosings.difference}<0 then -${dailyClosings.difference}::bigint else 0 end)`,overage:sql<string>`sum(case when ${dailyClosings.difference}>0 then ${dailyClosings.difference} else 0 end)`}).from(dailyClosings).where(and(gte(dailyClosings.businessDate,first),lt(dailyClosings.businessDate,next))),
    ]);
    const months:AnnualMonth[]=Array.from({length:12},(_,i)=>({month:year+"-"+String(i+1).padStart(2,"0"),sales:0,cash:0,online:0,expenses:0,saleCount:0,orders:0,cogs:0,wastage:0,purchases:0}));
    const map=new Map(months.map(m=>[m.month,m]));
    for(const row of sales){const m=map.get(row.month);if(!m)continue;const amount=n(row.amount);if(row.type==="sale"){m.sales+=amount;m.saleCount+=n(row.count);if(row.mode==="online")m.online+=amount;else m.cash+=amount;}else m.expenses+=amount;}
    for(const row of orderCounts){const m=map.get(row.month);if(m)m.orders=n(row.count);}
    for(const row of costs){const m=map.get(row.month);if(!m)continue;if(row.reason==="consumption")m.cogs+=n(row.cost)/100;else if(row.reason==="wastage"||row.reason==="correction-out")m.wastage+=n(row.cost)/100;}
    for(const row of purchases){const m=map.get(row.month);if(m)m.purchases=n(row.cost)/100;}
    const used=new Map(usage.map(row=>[row.id,n(row.used)]));
    const c=closed[0];
    const result:AnnualReport={year,months,hours:Array.from({length:24},(_,h)=>{const row=byHour.find(x=>n(x.hour)===h);return{hour:h,sales:n(row?.sales),count:n(row?.count)};}),products:products.map(x=>({name:x.name,quantity:n(x.quantity),revenue:n(x.revenue)})),suppliers:suppliers.map(x=>({name:x.name||"Unspecified supplier",total:n(x.total)/100,count:n(x.count)})),forecast:stock.map(x=>forecastStock({id:x.id,name:x.name,unit:x.unit,stock:x.stockQty,reorderAt:x.reorderAt,used:used.get(x.id)??0})),closing:{count:n(c?.count),difference:n(c?.difference),shortage:n(c?.shortage),overage:n(c?.overage)},forecastDays:28,forecastAsOf:today};
    return NextResponse.json(result,{headers});
  }catch(error){console.error("Annual analytics failed",error);return NextResponse.json({error:"Analytics unavailable. Verify inventory tables and try again."},{status:503,headers});}
}
