import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { customerOtpChallenges } from "@/db/schema";
import { customerOtpWhatsAppConfig } from "@/lib/whatsapp-config";

const OTP_WINDOW_SECONDS=300;
export type OtpPurpose="checkout"|"signin";
export function otpConfigured() {
  return Boolean(customerOtpWhatsAppConfig(process.env)) &&
    (process.env.ONLINE_OTP_SIGNING_SECRET?.length??0)>=32;
}
function signature(value:string) {
  const secret=process.env.ONLINE_OTP_SIGNING_SECRET;
  if(!secret || secret.length<32) throw Error("Verification not configured.");
  return createHmac("sha256",secret).update(value).digest("hex");
}
export function issueProof(phone:string,id:string) {
  const expires=Math.floor(Date.now()/1000)+600;
  return expires+"."+signature("proof:"+phone+":"+id+":"+expires);
}
export function validProof(phone:string,id:string,proof:string) {
  if(!otpConfigured()||!/^\d{10}\.[a-f0-9]{64}$/.test(proof))return false;
  const [expiry,mac]=proof.split(".");
  if(Number(expiry)<Math.floor(Date.now()/1000))return false;
  return timingSafeEqual(Buffer.from(mac,"hex"),Buffer.from(signature("proof:"+phone+":"+id+":"+expiry),"hex"));
}
async function hit(key:string,seconds:number,limit:number){
  const bucket=Math.floor(Date.now()/1000/seconds);
  const result=await getDb().execute(sql`insert into online_rate_limits ("key",bucket,hits) values (${key},${bucket},1)
    on conflict ("key") do update set hits=case when online_rate_limits.bucket=excluded.bucket then online_rate_limits.hits+1 else 1 end,bucket=excluded.bucket
    returning hits`);
  return Number(result.rows[0]?.hits)<=limit;
}
export async function throttle(phone:string,action:"send"|"check"){
  // Global limits cap provider costs even when attackers rotate phone numbers.
  if(!await hit("global:"+action,3600,action==="send"?30:150))return false;
  const key=signature("rate:"+phone);
  if(action==="send"&&!await hit("phone:cooldown:"+key,60,1))return false;
  return hit("phone:"+action+":"+key,3600,action==="send"?3:8);
}

function sameCode(a:string,b:string){
  return a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
}
function codeHash(phone:string,id:string,purpose:OtpPurpose,code:string){
  return signature("otp:"+purpose+":"+phone+":"+id+":"+code);
}
export async function verifyOtp(phone:string,id:string,code:string,purpose:OtpPurpose){
  if(!otpConfigured()||!/^\d{6}$/.test(code))return false;
  const db=getDb(),now=new Date(),hash=codeHash(phone,id,purpose,code);
  const [accepted]=await db.update(customerOtpChallenges).set({consumedAt:now,attempts:sql`${customerOtpChallenges.attempts}+1`}).where(and(
    eq(customerOtpChallenges.id,id),eq(customerOtpChallenges.phone,phone),eq(customerOtpChallenges.purpose,purpose),
    eq(customerOtpChallenges.codeHash,hash),isNull(customerOtpChallenges.consumedAt),
    lt(customerOtpChallenges.attempts,5),sql`${customerOtpChallenges.expiresAt}>${now}`,
  )).returning({id:customerOtpChallenges.id});
  if(accepted)return true;
  await db.update(customerOtpChallenges).set({attempts:sql`least(${customerOtpChallenges.attempts}+1,5)`}).where(and(
    eq(customerOtpChallenges.id,id),eq(customerOtpChallenges.phone,phone),eq(customerOtpChallenges.purpose,purpose),
    isNull(customerOtpChallenges.consumedAt),lt(customerOtpChallenges.attempts,5),
  ));
  return false;
}
export async function sendOtp(phone:string,id:string,purpose:OtpPurpose){
  const config=customerOtpWhatsAppConfig(process.env);
  if(!config)return false;
  const db=getDb(),code=randomInt(0,1_000_000).toString().padStart(6,"0");
  await db.delete(customerOtpChallenges).where(lt(customerOtpChallenges.expiresAt,new Date(Date.now()-OTP_WINDOW_SECONDS*1000)));
  await db.insert(customerOtpChallenges).values({
    id,phone,purpose,codeHash:codeHash(phone,id,purpose,code),expiresAt:new Date(Date.now()+OTP_WINDOW_SECONDS*1000),
  }).onConflictDoUpdate({target:customerOtpChallenges.id,set:{
    phone,purpose,codeHash:codeHash(phone,id,purpose,code),attempts:0,consumedAt:null,
    expiresAt:new Date(Date.now()+OTP_WINDOW_SECONDS*1000),createdAt:new Date(),
  }});
  const response=await fetch("https://graph.facebook.com/"+config.version+"/"+config.phoneId+"/messages",{
    method:"POST",
    headers:{Authorization:"Bearer "+config.token,"Content-Type":"application/json"},
    body:JSON.stringify({
      messaging_product:"whatsapp",recipient_type:"individual",to:"91"+phone,type:"template",
      template:{name:config.template,language:{code:config.language},components:[
        {type:"body",parameters:[{type:"text",text:code}]},
        {type:"button",sub_type:"url",index:"0",parameters:[{type:"text",text:code}]},
      ]},
    }),
    cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),
  });
  const data=await response.json() as {messages?:{id?:string}[]};
  const sent=response.ok&&typeof data.messages?.[0]?.id==="string";
  if(!sent)await db.delete(customerOtpChallenges).where(eq(customerOtpChallenges.id,id));
  return sent;
}
