import {sql} from "drizzle-orm";
/** Must be executed in the same transaction as all POS sale/stock writes. */
export function completeOnlineOrderQuery(id:string,expectedStatus:string,posOrderId:string){
 return sql`update online_orders set status='completed',pos_order_id=${posOrderId}::uuid,updated_at=now() where id=${id}::uuid and status=${expectedStatus} and pos_order_id is null`;
}
export function assertOnlineOrderLink(id:string,posOrderId:string){
 return sql`select 1/(case when exists(select 1 from online_orders where id=${id}::uuid and status='completed' and pos_order_id=${posOrderId}::uuid) then 1 else 0 end)`;
}
