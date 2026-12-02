import {sql} from "drizzle-orm";
export const canRestockSql=sql`(
 exists(select 1 from order_items li where li.order_id=o.id)
 and (select coalesce(sum(li.quantity),0) from order_items li where li.order_id=o.id)=o.item_count
 and not exists(select 1 from ingredient_movements im where im.order_id=o.id and im.reason='consumption')
 and not exists(select 1 from order_items li left join menu_items m on m.id=li.menu_item_id
 where li.order_id=o.id and (m.id is null or lower(m.category) not in ('biscuits','water') or li.quantity<=0))
)`;
/** Unique refund row gates all side effects, including concurrent attempts. */
export function refundQuery(input:{id:string;orderId:string;amount:number;paymentMode:"cash"|"online";reason:string;reference:string;restock:boolean;actorId:string}){
 const {id,orderId,amount,paymentMode,reason,reference,restock,actorId}=input;
 return sql`
 with eligible as (
   select o.id as order_id,t.id as original_transaction_id,t.amount,t.payment_mode
   from orders o join checkout_requests c on c.order_id=o.id
   join transactions t on t.order_id=o.id
   where o.id=${orderId}::uuid and t.type='sale' and t.amount=${amount} and t.amount>0
   and o.total=t.amount and t.payment_mode=${paymentMode}
   and (c.receipt->>'total')::int=t.amount and c.receipt->>'paymentMode'=t.payment_mode
   and (select count(*) from transactions x where x.order_id=o.id)=1
   and (not ${restock}::boolean or ${canRestockSql})
 ), recorded as (
   insert into order_refunds(id,order_id,original_transaction_id,amount,payment_mode,reason,reference,restocked,actor_id)
   select ${id}::uuid,order_id,original_transaction_id,amount,payment_mode,${reason},${reference},${restock},${actorId}
   from eligible on conflict(order_id) do nothing returning *
 ), return_qty as (
   select li.menu_item_id,sum(li.quantity)::int as qty from recorded r
   join order_items li on li.order_id=r.order_id where r.restocked group by li.menu_item_id
 ), restocked as (
   update menu_items m set stock_qty=m.stock_qty+q.qty from return_qty q where m.id=q.menu_item_id returning m.id
 ), reversal as (
   insert into transactions(id,type,category,amount,note,payment_mode,order_id,created_at)
   select id,'sale','POS refund',-amount,'Full refund · '||reason,payment_mode,order_id,created_at from recorded returning id
 ), audited as (
   insert into staff_audit(actor_id,action,target_id)
   select actor_id,'order-refund',order_id::text from recorded returning id
 )
 select id from recorded
 `;
}
