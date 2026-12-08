import {sql} from "drizzle-orm";
const instant=(d:string)=>new Date(d+"T00:00:00+05:30").toISOString();
/** One statement snapshot for each daily summary. Values are operating figures, not owner/payroll ledgers. */
export function dailySummaryQuery(date:string,next:string){
 const start=instant(date),end=instant(next);
 return sql`
 with t as (select
 coalesce(sum(amount) filter(where type='sale' and amount>0),0)::bigint as gross,
 coalesce(sum(-amount::bigint) filter(where type='sale' and amount<0),0)::bigint as refunds,
 coalesce(sum(amount) filter(where type='sale' and payment_mode<>'online'),0)::bigint as cash,
 coalesce(sum(amount) filter(where type='sale' and payment_mode='online'),0)::bigint as online,
 coalesce(sum(amount) filter(where type='expense' and not stock_receipt),0)::bigint as expenses,
 count(*) filter(where type='sale' and amount>0)::int as sales
 from transactions where created_at>=${start}::timestamptz and created_at<${end}::timestamptz),
 m as (select
 coalesce(sum(-quantity_change::bigint*unit_cost_paise) filter(where reason='consumption'),0)::bigint as cogs,
 coalesce(sum(-quantity_change::bigint*unit_cost_paise) filter(where reason in ('wastage','correction-out')),0)::bigint as waste
 from ingredient_movements where created_at>=${start}::timestamptz and created_at<${end}::timestamptz)
 select ${date}::text as date,t.gross as "grossSales",t.refunds,t.gross-t.refunds as "netSales",t.cash as "cashSales",t.online as "onlineSales",t.expenses,t.sales as "saleCount",m.cogs as "ingredientCostPaise",m.waste as "wastagePaise",(select difference from daily_closings where business_date=${date}::date) as "posClosingDifference" from t cross join m
 `;
}
export function demandQuery(first:string,end:string){
 const start=instant(first),stop=instant(end);
 return sql`
 with days as (
 select to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') as date,
 coalesce(sum(amount) filter(where type='sale' and amount>0),0)::bigint as value
 from transactions where created_at>=${start}::timestamptz and created_at<${stop}::timestamptz group by 1
 ), paid_orders as (
 select o.id,o.created_at from orders o where o.created_at>=${start}::timestamptz and o.created_at<${stop}::timestamptz
 and exists(select 1 from transactions t where t.order_id=o.id and t.type='sale' and t.amount>0)
 ), product as (
 select oi.menu_item_id as id,to_char(o.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') as date,sum(oi.quantity)::bigint as value
 from order_items oi join paid_orders o on o.id=oi.order_id where oi.menu_item_id is not null group by 1,2
 ), usage as (
 select ingredient_id as id,to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') as date,
 coalesce(sum(-quantity_change::bigint) filter(where reason='consumption'),0)::bigint as value,
 coalesce(sum(-quantity_change::bigint*unit_cost_paise) filter(where reason in ('wastage','correction-out')),0)::bigint as waste
 from ingredient_movements where created_at>=${start}::timestamptz and created_at<${stop}::timestamptz
 and reason in ('consumption','wastage','correction-out') group by 1,2
 ), hours as (
 select extract(hour from created_at at time zone 'Asia/Kolkata')::int as hour,count(*)::int as count,sum(amount)::bigint as "grossSales"
 from transactions where type='sale' and amount>0 and created_at>=${start}::timestamptz and created_at<${stop}::timestamptz
 and (created_at at time zone 'UTC')::time<>'12:00:00'::time group by 1
 )
 select coalesce((select jsonb_agg(days order by date) from days),'[]'::jsonb) as days,
 coalesce((select jsonb_agg(product order by date) from product),'[]'::jsonb) as products,
 coalesce((select jsonb_agg(usage order by date) from usage),'[]'::jsonb) as usage,
 coalesce((select jsonb_agg(hours order by hour) from hours),'[]'::jsonb) as hours
 `;
}
