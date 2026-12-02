import {eq,desc,sql} from "drizzle-orm";
import {randomBytes} from "node:crypto";
import {NextResponse} from "next/server";
import {getDb} from "@/db";
import {loyaltyMembers,loyaltyClaims,loyaltyRewards,orders} from "@/db/schema";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {isUuid} from "@/lib/pos-checkout";
import {normalizeMembershipCode} from "@/lib/loyalty";
import {memberBalance,lockMember,claimQuery,redeemQuery} from "@/lib/loyalty-query";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
async function manager(request:Request){const auth=await authorizeShopRequest(request);if(auth instanceof NextResponse)return auth;return auth.role==="cashier"?fail("Manager access required.",403):auth;}
async function membership(code:string){
 const db=getDb(),[member]=await db.select().from(loyaltyMembers).where(eq(loyaltyMembers.code,code));
 if(!member)return null;
 const [balance,purchases,rewards]=await Promise.all([
 db.execute(sql`select ${memberBalance(member.id)} as points`),
 db.select({orderNo:orders.orderNo,total:orders.total,points:loyaltyClaims.points,createdAt:orders.createdAt,refunded:sql<boolean>`exists(select 1 from order_refunds r where r.order_id=${orders.id})`}).from(loyaltyClaims).innerJoin(orders,eq(loyaltyClaims.orderId,orders.id)).where(eq(loyaltyClaims.memberId,member.id)).orderBy(desc(orders.createdAt)).limit(100),
 db.select({id:loyaltyRewards.id,itemName:loyaltyRewards.itemName,points:loyaltyRewards.points,createdAt:loyaltyRewards.createdAt}).from(loyaltyRewards).where(eq(loyaltyRewards.memberId,member.id)).orderBy(desc(loyaltyRewards.createdAt)).limit(100)
 ]);
 return {member,points:Number(balance.rows[0]?.points??0),purchases,rewards};
}
export async function GET(request:Request){
 const auth=await manager(request);if(auth instanceof NextResponse)return auth;
 try{const code=normalizeMembershipCode(new URL(request.url).searchParams.get("code"));const data=await membership(code);return data?NextResponse.json(data,{headers}):fail("Membership not found.",404);}catch(e){if(e instanceof Error&&e.message.startsWith("Enter"))return fail(e.message);console.error("Loyalty read failed",e);return fail("Loyalty unavailable. Apply migration 0010.",503);}
}
export async function POST(request:Request){
 const auth=await manager(request);if(auth instanceof NextResponse)return auth;
 let p:Record<string,unknown>;try{const raw:unknown=await request.json();if(!raw||typeof raw!=="object"||Array.isArray(raw))return fail("Invalid request.");p=raw as Record<string,unknown>;}catch{return fail("Invalid request.");}
 try{
 const db=getDb();
 if(p.kind==="create"){
 if(!isUuid(p.id)||p.consent!==true)return fail("Confirm voluntary membership.");
 const nickname=typeof p.nickname==="string"?p.nickname.trim().slice(0,40):"";
 await db.insert(loyaltyMembers).values({id:p.id,code:randomBytes(6).toString("hex").toUpperCase(),nickname}).onConflictDoNothing({target:loyaltyMembers.id});
 const [member]=await db.select().from(loyaltyMembers).where(eq(loyaltyMembers.id,p.id));
 if(!member||member.nickname!==nickname)return fail("Membership request already used.",409);
 return NextResponse.json(await membership(member.code),{headers});
 }
 const code=normalizeMembershipCode(p.code),[member]=await db.select().from(loyaltyMembers).where(eq(loyaltyMembers.code,code));
 if(!member)return fail("Membership not found.",404);
 if(p.kind==="claim"){
 const orderNo=Number(p.orderNo);if(!Number.isSafeInteger(orderNo)||orderNo<=0||orderNo>2147483647)return fail("Enter a valid receipt number.");
 await db.batch([db.execute(lockMember(member.id)),db.execute(claimQuery(member.id,orderNo,auth.userId))]);
 const [claimed]=await db.select({memberId:loyaltyClaims.memberId}).from(loyaltyClaims).innerJoin(orders,eq(loyaltyClaims.orderId,orders.id)).where(eq(orders.orderNo,orderNo));
 if(claimed?.memberId!==member.id)return fail("Receipt already claimed, refunded, not eligible, or below ₹10.",409);
 }else if(p.kind==="redeem"){
 if(!isUuid(p.id)||p.confirmed!==true)return fail("Confirm the customer requested this reward.");
 await db.batch([db.execute(lockMember(member.id)),db.execute(redeemQuery({memberId:member.id,id:p.id,actorId:auth.userId}))]);
 const [reward]=await db.select().from(loyaltyRewards).where(eq(loyaltyRewards.id,p.id));
 if(!reward||reward.memberId!==member.id)return fail("Reward not recorded. Check points, active membership, and the standard tea recipe.",409);
 }else if(p.kind==="deactivate"){
 if(auth.role!=="owner")return fail("Owner access required.",403);
 await db.update(loyaltyMembers).set({active:false,nickname:""}).where(eq(loyaltyMembers.id,member.id));
 }else return fail("Unknown loyalty operation.");
 return NextResponse.json(await membership(code),{headers});
 }catch(e){if(e instanceof Error&&e.message.startsWith("Enter"))return fail(e.message);console.error("Loyalty write failed",e);return fail("Could not confirm action. Look up membership before retrying; do not serve a second reward.",503);}
}
