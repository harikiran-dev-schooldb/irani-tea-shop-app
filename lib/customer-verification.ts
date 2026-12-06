import { createHmac, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { customerOtpWhatsAppConfig } from "@/lib/whatsapp-config";

const OTP_WINDOW_SECONDS=300;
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

function otpCode(phone:string,id:string,bucket:number){
  const digest=Buffer.from(signature("otp:"+phone+":"+id+":"+bucket),"hex");
  return (digest.readUInt32BE(0)%1_000_000).toString().padStart(6,"0");
}
function sameCode(a:string,b:string){
  return a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
}
export function validOtp(phone:string,id:string,code:string,now=Date.now()){
  if(!otpConfigured()||!/^\d{6}$/.test(code))return false;
  const bucket=Math.floor(now/1000/OTP_WINDOW_SECONDS);
  return sameCode(code,otpCode(phone,id,bucket))||sameCode(code,otpCode(phone,id,bucket-1));
}
export async function sendOtp(phone:string,id:string){
  const config=customerOtpWhatsAppConfig(process.env);
  if(!config)return false;
  const bucket=Math.floor(Date.now()/1000/OTP_WINDOW_SECONDS),code=otpCode(phone,id,bucket);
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
  return response.ok&&typeof data.messages?.[0]?.id==="string";
}
