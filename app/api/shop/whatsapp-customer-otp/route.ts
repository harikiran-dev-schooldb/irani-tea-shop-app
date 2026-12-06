import { NextResponse } from "next/server";
import { authorizeShopRequest } from "@/lib/shop-auth";
import { customerOtpTemplateAdminConfig } from "@/lib/whatsapp-config";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});

async function owner(request:Request){
 const auth=await authorizeShopRequest(request);
 if(auth instanceof NextResponse)return auth;
 if(auth.role!=="owner"||auth.source!=="clerk")return fail("Owner access required.",403);
 return auth;
}
async function readStatus(){
 const config=customerOtpTemplateAdminConfig(process.env);
 if(!config)return null;
 const url=new URL("https://graph.facebook.com/"+config.version+"/"+config.wabaId+"/message_templates");
 url.searchParams.set("name",config.template);
 url.searchParams.set("category","AUTHENTICATION");
 const response=await fetch(url,{headers:{Authorization:"Bearer "+config.token},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
 const body=await response.json() as {data?:{name?:string;language?:string;status?:string;category?:string}[]};
 if(!response.ok)throw Error("Meta template lookup failed.");
 const template=body.data?.find(item=>item.name===config.template&&item.language===config.language);
 return {template:config.template,language:config.language,status:template?.status?.toLowerCase()??"missing"};
}
export async function GET(request:Request){
 const auth=await owner(request);if(auth instanceof NextResponse)return auth;
 try{
  const status=await readStatus();
  return status?NextResponse.json(status,{headers}):fail("WhatsApp customer verification is not configured.",503);
 }catch{return fail("Could not read the Meta template status.",503);}
}
export async function POST(request:Request){
 if(!request.headers.get("authorization")?.startsWith("Bearer ")||!request.headers.get("content-type")?.startsWith("application/json"))return fail("Sign in and submit from the owner workspace.",401);
 const auth=await owner(request);if(auth instanceof NextResponse)return auth;
 const config=customerOtpTemplateAdminConfig(process.env);
 if(!config||process.env.VERCEL_ENV!=="production")return fail("Production WhatsApp customer verification is not configured.",503);
 try{
  const raw=await request.text();if(raw.length>256)return fail("Invalid request.",400);
  const input=JSON.parse(raw) as {confirmed?:unknown};
  if(input.confirmed!==true)return fail("Confirm the Meta authentication template setup.",409);
  const response=await fetch("https://graph.facebook.com/"+config.version+"/"+config.wabaId+"/upsert_message_templates",{
   method:"POST",headers:{Authorization:"Bearer "+config.token,"Content-Type":"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),
   body:JSON.stringify({name:config.template,languages:[config.language],category:"AUTHENTICATION",components:[
    {type:"BODY",add_security_recommendation:true},
    {type:"FOOTER",code_expiration_minutes:10},
    {type:"BUTTONS",buttons:[{type:"OTP",otp_type:"COPY_CODE"}]},
   ]}),
  });
  if(!response.ok)return fail("Meta did not accept the authentication template. Check token permissions and template limits.",502);
  return NextResponse.json(await readStatus(),{headers});
 }catch{return fail("Meta template setup could not be confirmed.",503);}
}
