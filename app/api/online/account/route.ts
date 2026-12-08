import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { onlineOrders } from "@/db/schema";
import { clearCustomerSession, customerSession, revokeCustomerSession } from "@/lib/customer-account";

export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});

export async function GET(request:Request){
 try{
  const session=await customerSession(request);
  if(!session)return reply({error:"Sign in with your mobile number."},401);
  const orders=await getDb().select({
   id:onlineOrders.id,status:onlineOrders.status,total:onlineOrders.total,fulfillment:onlineOrders.fulfillment,
   scheduledFor:onlineOrders.scheduledFor,estimatedReadyAt:onlineOrders.estimatedReadyAt,
   paymentMethod:onlineOrders.paymentMethod,lines:onlineOrders.lines,createdAt:onlineOrders.createdAt,
  }).from(onlineOrders).where(eq(onlineOrders.customerAccountId,session.account.id)).orderBy(desc(onlineOrders.createdAt)).limit(20);
  return reply({account:{id:session.account.id,phone:session.account.phone,name:session.account.name,address:session.account.address},orders});
 }catch{return reply({error:"Customer account is temporarily unavailable."},503);}
}

export async function DELETE(request:Request){
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 try{
  await revokeCustomerSession(request);
  return clearCustomerSession(reply({signedOut:true}));
 }catch{return clearCustomerSession(reply({signedOut:true}));}
}
