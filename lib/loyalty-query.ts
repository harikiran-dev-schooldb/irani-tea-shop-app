import {sql} from "drizzle-orm";
/** Refunds are derived from the immutable order refund ledger; no mutable balance. */
export function memberBalance(memberId:string){
 return sql`(coalesce((select sum(c.points)::bigint from loyalty_claims c where c.member_id=${memberId}::uuid and not exists(select 1 from order_refunds r where r.order_id=c.order_id)),0)-coalesce((select sum(points)::bigint from loyalty_rewards where member_id=${memberId}::uuid),0))`;
}
export function lockMember(memberId:string){return sql`select id from loyalty_members where id=${memberId}::uuid for update`;}
export function claimQuery(memberId:string,orderNo:number,actorId:string){
 return sql`
 insert into loyalty_claims(order_id,member_id,points,actor_id)
 select o.id,m.id,o.total/10,${actorId} from orders o join checkout_requests c on c.order_id=o.id
 cross join loyalty_members m
 where o.order_no=${orderNo} and m.id=${memberId}::uuid and m.active and o.total>=10
 and (c.receipt->>'total')::int=o.total
 and exists(select 1 from transactions t where t.order_id=o.id and t.type='sale' and t.amount=o.total and t.amount>0)
 and not exists(select 1 from order_refunds r where r.order_id=o.id)
 on conflict(order_id) do nothing returning order_id
 `;
}
/** Run after lockMember in the same READ COMMITTED transaction. Stock and
 * ingredient costs are consumed atomically; a reward is not a paid sale. */
export function redeemQuery(input:{memberId:string;id:string;actorId:string}){
 const {memberId,id,actorId}=input;
 return sql`
 with product as (
 select m.id,m.name from menu_items m where lower(trim(m.name))='irani tea' and m.is_available
 and (select count(*) from menu_items where lower(trim(name))='irani tea' and is_available)=1
 ), recipe as (
 select r.ingredient_id,r.quantity from recipe_ingredients r join product p on p.id=r.menu_item_id where r.quantity>0
 ), awarded as (
 insert into loyalty_rewards(id,member_id,menu_item_id,item_name,points,actor_id)
 select ${id}::uuid,m.id,p.id,p.name,10,${actorId} from loyalty_members m cross join product p
 where m.id=${memberId}::uuid and m.active and ${memberBalance(memberId)}>=10
 and exists(select 1 from recipe)
 on conflict(id) do nothing returning *
 ), stock as (
 update menu_items m set stock_qty=m.stock_qty-1 from awarded a where m.id=a.menu_item_id and m.stock_qty>=1 and m.is_available returning m.id
 ), used as (
 update ingredients i set stock_qty=i.stock_qty-r.quantity from recipe r,awarded a where i.id=r.ingredient_id and i.stock_qty>=r.quantity returning i.id,i.unit_cost_paise,r.quantity
 ), costs as (
 insert into ingredient_movements(ingredient_id,quantity_change,unit_cost_paise,reason,note)
 select id,-quantity,unit_cost_paise,'consumption','Loyalty reward '||${id} from used returning id
 ), audited as (
 insert into staff_audit(actor_id,action,target_id) select actor_id,'loyalty-reward',id::text from awarded returning id
 )
 select a.id,1/(case when (select count(*) from stock)=1 and (select count(*) from used)=(select count(*) from recipe) then 1 else 0 end) as stock_valid from awarded a
 `;
}
