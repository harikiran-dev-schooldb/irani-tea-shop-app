import {sql} from "drizzle-orm";
export function reconciliationQuery(first:string,next:string,extendedFirst:string,extendedNext:string){
 const start=new Date(extendedFirst+"T00:00:00+05:30").toISOString(),end=new Date(extendedNext+"T00:00:00+05:30").toISOString();
 return sql`
 with credits as (
 select c.id,c.account_alias as account,c.reference,c.business_date::text as date,c.amount_paise as "amountPaise",c.excluded_reason as "excludedReason",l.sale_id as "saleId"
 from reconciliation_credits c left join reconciliation_links l on l.credit_id=c.id
 where c.business_date>=${first}::date and c.business_date<${next}::date
 ), sales as (
 select t.id,to_char(t.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') as date,t.amount::bigint*100 as "amountPaise",o.order_no as "orderNo",l.credit_id as "creditId",t.amount<0 as refund
 from transactions t left join orders o on o.id=t.order_id left join reconciliation_links l on l.sale_id=t.id
 where t.type='sale' and t.payment_mode='online' and t.amount<>0 and t.created_at>=${start}::timestamptz and t.created_at<${end}::timestamptz
 ), events as (select id,kind,detail,created_at as "createdAt" from reconciliation_events order by created_at desc limit 100)
 select coalesce((select jsonb_agg(credits order by date,reference) from credits),'[]'::jsonb) as credits,
 coalesce((select jsonb_agg(sales order by date,id) from sales),'[]'::jsonb) as sales,
 coalesce((select jsonb_agg(events order by "createdAt" desc) from events),'[]'::jsonb) as events
 `;
}
