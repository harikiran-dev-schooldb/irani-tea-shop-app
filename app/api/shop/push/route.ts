import {NextResponse} from "next/server";
import {sql} from "drizzle-orm";
import {getDb} from "@/db";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {endpointHash,pushConfig,pushEndpoint} from "@/lib/pwa-push-crypto";
import {deliverPush} from "@/lib/pwa-push-server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:Request){
 const auth=await authorizeShopRequest(request);if(auth instanceof NextResponse)return auth;
 if(auth.role!=="owner"||auth.source!=="clerk")return reply({error:"Owner access required."},403);
 const config=pushConfig();
 return reply({configured:!!config,publicKey:config?.publicKey??null});
}
export async function POST(request:Request){
 const auth=await authorizeShopRequest(request);if(auth instanceof NextResponse)return auth;
 if(auth.role!=="owner"||auth.source!=="clerk")return reply({error:"Owner access required."},403);
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 try{
 const raw=await request.text();if(raw.length>4096)return reply({error:"Request too large."},413);
 const p=JSON.parse(raw) as {action?:string;endpoint?:unknown;orders?:unknown;daily?:unknown;stock?:unknown};
 const endpoint=pushEndpoint(p.endpoint);if(!endpoint)return reply({error:"Unsupported push subscription."},400);
 const hash=endpointHash(endpoint),db=getDb();
 if(p.action==="disable"){
  await db.execute(sql`delete from shop_push_devices where endpoint_hash=${hash} and actor_id=${auth.userId}`);
  return reply({ok:true});
 }
 if(!pushConfig())return reply({error:"Push delivery is not configured."},503);
 if(p.action==="status"){
  const result=await db.execute(sql`select orders,daily,stock from shop_push_devices where endpoint_hash=${hash} and actor_id=${auth.userId} and updated_at>now()-interval '90 days'`);
  return reply({enabled:!!result.rows.length,orders:result.rows[0]?.orders??true,daily:result.rows[0]?.daily??true,stock:result.rows[0]?.stock??true});
 }
 if(p.action==="enable"){
  if(typeof p.orders!=="boolean"||typeof p.daily!=="boolean"||typeof p.stock!=="boolean")return reply({error:"Choose notification preferences."},400);
  const result=await db.execute(sql`insert into shop_push_devices(endpoint_hash,endpoint,actor_id,orders,daily,stock)
  select ${hash},${endpoint},${auth.userId},${p.orders},${p.daily},${p.stock}
  where exists(select 1 from shop_push_devices where endpoint_hash=${hash} and actor_id=${auth.userId})
     or (select count(*) from shop_push_devices where actor_id=${auth.userId} and updated_at>now()-interval '90 days')<10
  on conflict(endpoint_hash) do update set orders=excluded.orders,daily=excluded.daily,stock=excluded.stock,updated_at=now()
  where shop_push_devices.actor_id=excluded.actor_id returning endpoint_hash`);
  return result.rows.length?reply({ok:true}):reply({error:"Device already linked or device limit reached. Disable the old subscription first."},409);
 }
 if(p.action==="test"){
  const result=await db.execute(sql`update shop_push_devices set last_test_at=now() where endpoint_hash=${hash} and actor_id=${auth.userId} and updated_at>now()-interval '90 days' and (last_test_at is null or last_test_at<now()-interval '60 seconds') returning endpoint,endpoint_hash,actor_id`);
  if(!result.rows.length)return reply({error:"Enable this device first, or retry after one minute."},429);
  const status=await deliverPush({endpoint,endpoint_hash:hash,actor_id:auth.userId});
  return status==="accepted"?reply({ok:true,status}):reply({error:status==="expired"?"Subscription expired. Disable and enable again.":"Push provider did not accept the message.",status},502);
 }
 return reply({error:"Unknown action."},400);
 }catch{return reply({error:"Push settings unavailable. Check database migration 0022."},503);}
}
