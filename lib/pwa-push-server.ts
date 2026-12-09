import {createClerkClient} from "@clerk/backend";
import {sql} from "drizzle-orm";
import {getDb} from "@/db";
import {businessDateKey} from "@/lib/monthly-report";
import {resolveExistingShopUserRole} from "@/lib/shop-auth";
import {pushConfig,pushEndpoint,vapidAuthorization} from "@/lib/pwa-push-crypto";
type Device={endpoint:string;endpoint_hash:string;actor_id:string};
export async function deliverPush(device:Device){
 const endpoint=pushEndpoint(device.endpoint),config=pushConfig();
 if(!endpoint||!config)return "unavailable";
 try{
  // RFC 8030 empty push: no customer, order, or financial information leaves the app.
  const response=await fetch(endpoint,{method:"POST",headers:{Authorization:vapidAuthorization(endpoint,config),TTL:"300",Urgency:"normal"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
  if(response.status===404||response.status===410){
   await getDb().execute(sql`delete from shop_push_devices where endpoint_hash=${device.endpoint_hash} and actor_id=${device.actor_id}`);
   return "expired";
  }
  return response.ok?"accepted":"failed";
 }catch{return "failed";}
}
export async function sendBusinessPush(kind:"orders"|"daily"|"stock"|"closing",eventKey:string){
 if(!pushConfig()||!process.env.CLERK_SECRET_KEY)return "disabled";
 try{
 const db=getDb();
 // Claim once per committed order or completed business day. This is best-effort, not a guaranteed queue.
 const claim=await db.execute(sql`insert into shop_push_events(event_key) values(${kind+":"+eventKey}) on conflict do nothing returning event_key`);
 if(!claim.rows.length)return "duplicate";
 const result=await db.execute(sql`select endpoint,endpoint_hash,actor_id from shop_push_devices where updated_at>now()-interval '90 days' and (case when ${kind}='orders' then orders when ${kind}='stock' then stock else daily end) order by updated_at desc limit 20`);
 const clerk=createClerkClient({secretKey:process.env.CLERK_SECRET_KEY});
 const roles=new Map<string,Promise<boolean>>();
 const isOwner=(id:string)=>{
  let pending=roles.get(id);
  if(!pending){pending=clerk.users.getUser(id).then(async user=>(await resolveExistingShopUserRole(user))==="owner").catch(()=>false);roles.set(id,pending);}
  return pending;
 };
 const devices=result.rows.map(r=>({endpoint:String(r.endpoint),endpoint_hash:String(r.endpoint_hash),actor_id:String(r.actor_id)}));
 await Promise.allSettled(devices.map(async device=>{if(await isOwner(device.actor_id))await deliverPush(device);}));
 return "attempted";
 }catch{return "unavailable";}
}

export async function checkLowStockPush(){
 if(!pushConfig())return "disabled";
 try{
  const today=businessDateKey(new Date());
  const result=await getDb().execute(sql`
   select exists(select 1 from ingredients i where
    (case when i.batch_tracked then coalesce((select sum(remaining_qty) from ingredient_batches b where b.ingredient_id=i.id and (expires_on is null or expires_on>=${today}::date)),0) else i.stock_qty end)<=i.reorder_at
   ) or exists(select 1 from menu_items where is_available and stock_qty<=low_stock_threshold) as low
  `);
  return result.rows[0]?.low===true?await sendBusinessPush("stock",today):"clear";
 }catch{return "unavailable";}
}
