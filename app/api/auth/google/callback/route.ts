import { NextRequest, NextResponse } from "next/server";
import { createClerkClient } from "@clerk/backend";
import { resolveExistingShopUserRole } from "@/lib/shop-auth";
import { uniqueExistingGoogleAccount } from "@/lib/shop-google-policy";
import { SHOP_GOOGLE_ORIGIN,STATE_COOKIE,TICKET_COOKIE,COOKIE_OPTIONS,googleConfig,exchangeGoogleCode,stateSchema,unseal,seal } from "@/lib/shop-google";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest){
 function finish(status:string){
  const response=NextResponse.redirect(SHOP_GOOGLE_ORIGIN+"/sso-callback?status="+status);
  response.cookies.set(STATE_COOKIE,"",{...COOKIE_OPTIONS,maxAge:0});
  response.cookies.set(TICKET_COOKIE,"",{...COOKIE_OPTIONS,maxAge:0});
  response.headers.set("Cache-Control","no-store");
  response.headers.set("Referrer-Policy","no-referrer");
  return response;
 }
 const config=googleConfig();
 if(!config||request.nextUrl.origin!==SHOP_GOOGLE_ORIGIN)return finish("configuration");
 const parsed=stateSchema.safeParse(unseal(request.cookies.get(STATE_COOKIE)?.value,config.signingSecret,"state"));
 if(!parsed.success||parsed.data.expires<=Date.now()||request.nextUrl.searchParams.get("state")!==parsed.data.state)return finish("expired");
 if(request.nextUrl.searchParams.has("error"))return finish("cancelled");
 const code=request.nextUrl.searchParams.get("code");
 if(!code||code.length>4096)return finish("expired");
 try{
  const email=await exchangeGoogleCode(code,parsed.data,config);
  if(!email)return finish("denied");
  const clerk=createClerkClient({secretKey:config.signingSecret,publishableKey:config.publishableKey});
  const accounts=await clerk.users.getUserList({emailAddress:[email],limit:100});
  if(accounts.totalCount>100)return finish("denied");
  const account=uniqueExistingGoogleAccount(accounts.data,email);
  if(!account||!await resolveExistingShopUserRole(account))return finish("denied");
  const {token}=await clerk.signInTokens.createSignInToken({userId:account.id,expiresInSeconds:60});
  const response=finish("ready");
  response.cookies.set(TICKET_COOKIE,seal({ticket:token,expires:Date.now()+60000},config.signingSecret,"ticket"),{...COOKIE_OPTIONS,maxAge:60});
  return response;
 }catch{
  console.error("Irani Google sign-in callback failed");
  return finish("error");
 }
}
