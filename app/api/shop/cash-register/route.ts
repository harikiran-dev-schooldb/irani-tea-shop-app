import {NextResponse} from "next/server";
import {sql,eq} from "drizzle-orm";
import {getDb} from "@/db";
import {accountingClosings} from "@/db/schema";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {businessDateKey} from "@/lib/monthly-report";
import {validDate} from "@/lib/finance";
import {accountingDailyQuery} from "@/lib/accounting-query";
import {accountingKeys,accountingTotals,type AccountingDay} from "@/lib/accounting";
import {cashEntryTotals,previousBusinessDate,type CashEntry} from "@/lib/cash-register";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:Request){
 const auth=await authorizeShopRequest(request);if(auth instanceof NextResponse)return auth;if(auth.role!=="owner")return reply({error:"Owner access required."},403);
 let date:string;try{date=validDate(new URL(request.url).searchParams.get("date")??businessDateKey(new Date()));if(date<"2000-01-01"||date>businessDateKey(new Date()))throw Error();}catch{return reply({error:"Choose a valid past or current date."},400);}
 try{
 const db=getDb(),next=new Date(Date.parse(date+"T00:00:00Z")+86400000).toISOString().slice(0,10),start=new Date(date+"T00:00:00+05:30").toISOString(),end=new Date(next+"T00:00:00+05:30").toISOString();
 const [result,daily,closing,previous]=await Promise.all([
 db.execute(sql`
 with entries as (
 select id::text,case when stock_receipt then 'stock-purchase' when type='sale' and amount<0 then 'refund' else type::text end as kind,category as description,note,created_at as recorded_at,case when type='expense' then -amount::bigint*100 else amount::bigint*100 end as amount
 from transactions where payment_mode is distinct from 'online' and created_at>=${start}::timestamptz and created_at<${end}::timestamptz
 union all select id::text,kind,case when kind='investment' then 'Owner cash added' else 'Owner withdrawal' end,note,created_at,case when kind='investment' then amount_paise::bigint else -amount_paise::bigint end from capital_movements where payment_mode='cash' and business_date=${date}::date
 union all select p.id::text,'supplier',i.supplier,p.note,p.created_at,-p.amount_paise::bigint from supplier_payments p join supplier_invoices i on i.id=p.invoice_id where p.payment_mode='cash' and p.business_date=${date}::date
 union all select id::text,kind,case when kind='salary' then 'Staff salary' else 'Staff advance' end,note,created_at,-amount_paise::bigint from staff_payroll where payment_mode='cash' and business_date=${date}::date
 ) select id,kind,description,note,recorded_at as "recordedAt",amount as "amountPaise" from entries order by recorded_at,id
 `),
 db.execute(accountingDailyQuery(date,next)),
 db.select().from(accountingClosings).where(eq(accountingClosings.businessDate,date)),
 db.select().from(accountingClosings).where(eq(accountingClosings.businessDate,previousBusinessDate(date)))
 ]);
 const entries=result.rows.map(row=>({id:String(row.id),kind:String(row.kind),description:String(row.description),note:String(row.note??""),recordedAt:String(row.recordedAt),amountPaise:Number(row.amountPaise)})) as CashEntry[];
 const day={date,...Object.fromEntries(accountingKeys.map(k=>[k,Number(daily.rows[0]?.[k]??0)]))} as AccountingDay;
 const totals=cashEntryTotals(entries);
 if(accountingKeys.some(k=>!Number.isSafeInteger(day[k]))||totals.movement!==accountingTotals(day).cashMovement)return reply({error:"Cash ledger changed or does not reconcile. Refresh before closing."},409);
 return reply({date,entries,totals,closing:closing[0]??null,previous:previous[0]??null});
 }catch(error){console.error("Cash register read failed",error instanceof Error?error.name:"error");return reply({error:"Cash register unavailable."},503);}
}
