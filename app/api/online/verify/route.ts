import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { customerAccounts } from "@/db/schema";
import { attachCustomerSession, createCustomerSession } from "@/lib/customer-account";
import { otpConfigured, issueProof, sendOtp, throttle, verifyOtp } from "@/lib/customer-verification";
import { onlineEnabled } from "@/lib/online-ordering";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
const schema=z.object({
 phone:z.string().regex(/^[6-9]\d{9}$/),id:z.string().uuid(),code:z.string().regex(/^\d{6}$/).optional(),
 purpose:z.enum(["checkout","signin"]).default("checkout"),remember:z.boolean().default(true),
});
export async function POST(request:Request){
 if(!onlineEnabled()||!otpConfigured())return reply({error:"Customer verification is not available yet."},503);
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 try{
   const raw=await request.text();
   if(raw.length>1000)return reply({error:"Request too large."},413);
   const input=schema.safeParse(JSON.parse(raw));
   if(!input.success)return reply({error:"Check your phone or verification code."},400);
   const {phone,id,code,purpose,remember}=input.data;
   if(!await throttle(phone,code?"check":"send"))return reply({error:"Too many requests. Please try again later."},429);
   const verified=code?await verifyOtp(phone,id,code,purpose):await sendOtp(phone,id,purpose);
   if(!verified)return reply({error:code?"Invalid or expired code.":"Could not send a WhatsApp code."},400);
   if(!code)return reply({sent:true});
   const [account]=await getDb().select().from(customerAccounts).where(eq(customerAccounts.phone,phone));
   if(purpose==="signin"&&!account)return reply({error:"No account exists for this mobile number yet. Place your first order to create one."},404);
   const response=reply({proof:purpose==="checkout"?issueProof(phone,id):undefined,account:account?{id:account.id,phone:account.phone,name:account.name,address:account.address}:null});
   if(!account)return response;
   return attachCustomerSession(response,await createCustomerSession(account.id),remember);
 }catch{return reply({error:"Verification unavailable. Try again later."},503);}
}
