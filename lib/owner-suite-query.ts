import {sql} from "drizzle-orm";
export function ownerReportQuery(first:string,next:string,today:string){
 const start=new Date(first+"T00:00:00+05:30").toISOString(),end=new Date(next+"T00:00:00+05:30").toISOString();
 return sql`
 with recipe as (
 select m.id,m.name,m.price::bigint*100 as "pricePaise",count(r.id)::int as "recipeCount",count(r.id) filter(where i.unit_cost_paise<=0)::int as "unknownCostCount",
 coalesce(sum(r.quantity::bigint*i.unit_cost_paise),0) as "recipeCostPaise"
 from menu_items m left join recipe_ingredients r on r.menu_item_id=m.id left join ingredients i on i.id=r.ingredient_id group by m.id
 ), paid as (
 select o.id from orders o where o.created_at>=${start}::timestamptz and o.created_at<${end}::timestamptz
 and exists(select 1 from transactions t where t.order_id=o.id and t.type='sale' and t.amount>0)
 and not exists(select 1 from order_refunds r where r.order_id=o.id)
 ), sold as (
 select oi.menu_item_id as id,sum(oi.quantity)::bigint as quantity,sum(oi.quantity::bigint*oi.unit_price*100) as revenue
 from order_items oi join paid p on p.id=oi.order_id group by 1
 ), costs as (
 select oi.order_id,count(*) as lines,min(oi.menu_item_id::text)::uuid as menu_id from order_items oi join paid p on p.id=oi.order_id group by oi.order_id having count(*)=1 and count(oi.menu_item_id)=1
 ), attributed as (
 select c.menu_id as id,sum(-im.quantity_change::bigint*im.unit_cost_paise) as cost from costs c join ingredient_movements im on im.order_id=c.order_id and im.reason='consumption' group by c.menu_id
 ), products as (
 select r.*,coalesce(s.quantity,0) as quantity,coalesce(s.revenue,0) as "grossRevenuePaise",coalesce(a.cost,0) as "historicalCostPaise" from recipe r left join sold s using(id) left join attributed a using(id)
 ), expenses as (
 select category,sum(amount::bigint*100) as "amountPaise" from transactions where type='expense' and not stock_receipt and created_at>=${start}::timestamptz and created_at<${end}::timestamptz group by category
 ), alerts as (
 select 'Expired ingredient lots' as label,count(*)::int as count from ingredient_batches where remaining_qty>0 and expires_on<${today}::date
 union all select 'Expiring within 3 days',count(*)::int from ingredient_batches where remaining_qty>0 and expires_on between ${today}::date and ${today}::date+3
 union all select 'Low usable ingredient stock',count(*)::int from ingredients i where (case when i.batch_tracked then coalesce((select sum(b.remaining_qty) from ingredient_batches b where b.ingredient_id=i.id and (b.expires_on is null or b.expires_on>=${today}::date)),0) else i.stock_qty end)<=i.reorder_at
 union all select 'Overdue supplier invoices',count(*)::int from supplier_invoices where amount_paise>paid_paise and due_date<${today}::date
 union all select 'Overdue purchase deliveries',count(*)::int from purchase_orders where status in ('issued','partial') and expected_on<${today}::date
 union all select 'Unmatched imported credits this month',count(*)::int from reconciliation_credits c where business_date>=${first}::date and business_date<${next}::date and excluded_reason is null and not exists(select 1 from reconciliation_links l where l.credit_id=c.id)
 union all select 'Unmatched online sales this month',count(*)::int from transactions t where t.type='sale' and t.payment_mode='online' and amount>0 and created_at>=${start}::timestamptz and created_at<${end}::timestamptz and not exists(select 1 from reconciliation_links l where l.sale_id=t.id)
 union all select 'Products with missing recipe or cost',count(*)::int from recipe where "recipeCount"=0 or "unknownCostCount">0
 )
 select coalesce((select jsonb_agg(products order by name) from products),'[]'::jsonb) as products,
 coalesce((select jsonb_agg(expenses order by category) from expenses),'[]'::jsonb) as expenses,
 coalesce((select jsonb_agg(alerts) from alerts),'[]'::jsonb) as alerts,
 (select summary from daily_business_summaries order by business_date desc limit 1) as summary
 `;
}
