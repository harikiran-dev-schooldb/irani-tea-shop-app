import {NextResponse} from "next/server";
import {and,gte,lt,sql} from "drizzle-orm";
import {getDb} from "@/db";
import {transactions,supplierInvoices,loyaltyMembers,loyaltyClaims,orderRefunds} from "@/db/schema";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {businessDateKey} from "@/lib/monthly-report";
import {addDays,dateSeries} from "@/lib/smart-business";
import {smartReport} from "@/lib/smart-business-server";
import {ownerInsights} from "@/lib/phase20-insights";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request){
 const auth=await authorizeShopRequest(request);
 if(auth instanceof NextResponse)return auth;
 if(auth.role!=="owner")return NextResponse.json({error:"Owner access required."},{status:403,headers});
 try{
 const today=businessDateKey(new Date()),yesterday=addDays(today,-1),start=addDays(today,-28),prior=addDays(today,-29);
 const db=getDb(),day=sql<string>`to_char(${transactions.createdAt} at time zone 'Asia/Kolkata','YYYY-MM-DD')`;
 const [report,rows,due,customers,refunds,products,cashRows]=await Promise.all([
 smartReport(yesterday,today),
 db.select({date:day,value:sql<number>`sum(${transactions.amount})`.mapWith(Number)}).from(transactions).where(and(sql`${transactions.type}='expense' and not ${transactions.stockReceipt}`,gte(transactions.createdAt,new Date(prior+"T00:00:00+05:30")),lt(transactions.createdAt,new Date(today+"T00:00:00+05:30")))).groupBy(day),
 db.select({supplier:supplierInvoices.supplier,dueDate:supplierInvoices.dueDate,balance:sql<number>`${supplierInvoices.amountPaise}-${supplierInvoices.paidPaise}`.mapWith(Number)}).from(supplierInvoices).where(sql`${supplierInvoices.paidPaise}<${supplierInvoices.amountPaise} and ${supplierInvoices.dueDate} <= ${addDays(today,7)}`).limit(100),
 db.select({id:loyaltyMembers.id,count:sql<number>`count(${loyaltyClaims.orderId})`.mapWith(Number),last:sql<string|null>`max(${loyaltyClaims.createdAt})::text`}).from(loyaltyMembers).leftJoin(loyaltyClaims,sql`${loyaltyClaims.memberId}=${loyaltyMembers.id} and not exists(select 1 from order_refunds r where r.order_id=${loyaltyClaims.orderId})`).where(sql`${loyaltyMembers.active}=true`).groupBy(loyaltyMembers.id),
 db.select({count:sql<number>`count(*)`.mapWith(Number),amount:sql<number>`coalesce(sum(${orderRefunds.amount}),0)`.mapWith(Number)}).from(orderRefunds).where(and(gte(orderRefunds.createdAt,new Date(start+"T00:00:00+05:30")),lt(orderRefunds.createdAt,new Date(today+"T00:00:00+05:30")))),
 db.execute(sql`select i.name, sum(i.quantity*i.unit_price)::float8 as revenue, sum(i.quantity)::float8 as units from order_items i join orders o on o.id=i.order_id where o.created_at >= ${start+"T00:00:00+05:30"}::timestamptz and o.created_at < ${today+"T00:00:00+05:30"}::timestamptz and not exists(select 1 from order_refunds r where r.order_id=o.id) and exists(select 1 from transactions t where t.order_id=o.id and t.type=\'sale\') group by i.name order by revenue desc limit 20`),
 db.execute(sql`select business_date::text as date,difference_paise::float8/100 as difference from accounting_closings where business_date >= ${start}::date and business_date < ${today}::date and difference_paise <> 0 order by business_date desc`)
 ]);
 const expenses=rows.length?dateSeries(rows.map(r=>r.date).sort()[0],today,rows):[];
 const cutoff=new Date(addDays(today,-30)+"T00:00:00+05:30").getTime();
 return NextResponse.json({date:yesterday,...ownerInsights(report,expenses),summary:report.summary,products:products.rows,cashDiscrepancies:cashRows.rows,due,customers:{active:customers.length,repeat:customers.filter(c=>c.count>=2).length,inactive:customers.filter(c=>c.last&&Date.parse(c.last)<cutoff).length,neverPurchased:customers.filter(c=>c.count===0).length},refunds:refunds[0]}, {headers});
 }catch(e){console.error("Owner intelligence unavailable",e);return NextResponse.json({error:"Owner intelligence unavailable."},{status:503,headers});}
}
