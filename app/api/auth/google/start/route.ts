import { NextRequest, NextResponse } from "next/server";
import { SHOP_GOOGLE_ORIGIN,SHOP_GOOGLE_CALLBACK,STATE_COOKIE,TICKET_COOKIE,COOKIE_OPTIONS,googleConfig,randomToken,challengeFor,seal } from "@/lib/shop-google";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest){
 const config=googleConfig();
 if(request.nextUrl.origin!==SHOP_GOOGLE_ORIGIN)return NextResponse.redirect(SHOP_GOOGLE_ORIGIN+"/");
 if(!config)return NextResponse.redirect(SHOP_GOOGLE_ORIGIN+"/sso-callback?status=configuration");
 const state={state:randomToken(),nonce:randomToken(),verifier:randomToken(),expires:Date.now()+600000};
 const url=new URL("https://accounts.google.com/o/oauth2/v2/auth");
 url.search=new URLSearchParams({client_id:config.clientId,redirect_uri:SHOP_GOOGLE_CALLBACK,response_type:"code",scope:"openid email",prompt:"select_account",state:state.state,nonce:state.nonce,code_challenge:challengeFor(state.verifier),code_challenge_method:"S256"}).toString();
 const response=NextResponse.redirect(url);
 response.cookies.set(STATE_COOKIE,seal(state,config.signingSecret,"state"),{...COOKIE_OPTIONS,maxAge:600});
 response.cookies.set(TICKET_COOKIE,"",{...COOKIE_OPTIONS,maxAge:0});
 response.headers.set("Cache-Control","no-store");
 response.headers.set("Referrer-Policy","no-referrer");
 return response;
}
