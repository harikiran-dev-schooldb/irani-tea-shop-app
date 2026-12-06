import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify, type JsonWebKey } from "node:crypto";
import { z } from "zod";
import { authoritativeGoogleEmail } from "./shop-google-policy";
export const SHOP_GOOGLE_ORIGIN="https://tea.schooldb.co.in";
export const SHOP_GOOGLE_CALLBACK=SHOP_GOOGLE_ORIGIN+"/api/auth/google/callback";
export const STATE_COOKIE="__Host-irani-google-state";
export const TICKET_COOKIE="__Host-irani-google-ticket";
export const COOKIE_OPTIONS={httpOnly:true,secure:true,sameSite:"lax" as const,path:"/"};
export function googleConfig(){
 const clientId=process.env.SHOP_GOOGLE_CLIENT_ID?.trim(),clientSecret=process.env.SHOP_GOOGLE_CLIENT_SECRET?.trim(),signingSecret=process.env.CLERK_SECRET_KEY?.trim(),publishableKey=process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim();
 if(!clientId||!clientSecret||!signingSecret||!publishableKey)return null;
 return {clientId,clientSecret,signingSecret,publishableKey};
}
export function randomToken(){return randomBytes(32).toString("base64url");}
export function challengeFor(verifier:string){return createHash("sha256").update(verifier).digest("base64url");}
export function seal(value:object,secret:string,purpose:"state"|"ticket"){
 const payload=Buffer.from(JSON.stringify(value)).toString("base64url");
 return payload+"."+createHmac("sha256",secret).update("irani-google:"+purpose+":"+payload).digest("base64url");
}
export function unseal(value:string|undefined,secret:string,purpose:"state"|"ticket"):unknown{
 if(!value||value.length>3800)return null;
 const [payload,signature,extra]=value.split(".");
 if(!payload||!signature||extra!==undefined)return null;
 const expected=createHmac("sha256",secret).update("irani-google:"+purpose+":"+payload).digest();
 const actual=Buffer.from(signature,"base64url");
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return null;
 try{return JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));}catch{return null;}
}
export const stateSchema=z.object({state:z.string().length(43),nonce:z.string().length(43),verifier:z.string().length(43),expires:z.number().int()});
export const ticketSchema=z.object({ticket:z.string().min(1).max(2500),expires:z.number().int()});
const claimsSchema=z.object({iss:z.enum(["https://accounts.google.com","accounts.google.com"]),aud:z.string(),azp:z.string().optional(),sub:z.string().min(1),nonce:z.string(),exp:z.number(),iat:z.number(),email:z.string(),email_verified:z.boolean(),hd:z.string().optional()});
export async function exchangeGoogleCode(code:string,state:z.infer<typeof stateSchema>,config:NonNullable<ReturnType<typeof googleConfig>>){
 const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({code,client_id:config.clientId,client_secret:config.clientSecret,redirect_uri:SHOP_GOOGLE_CALLBACK,grant_type:"authorization_code",code_verifier:state.verifier}),cache:"no-store",signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw new Error("Google code exchange failed");
 const tokens=z.object({id_token:z.string().max(16000)}).parse(await response.json());
 const [header,payload,signature,extra]=tokens.id_token.split(".");
 if(!header||!payload||!signature||extra!==undefined)throw new Error("Invalid Google identity");
 const parsedHeader=z.object({alg:z.literal("RS256"),kid:z.string().min(1)}).parse(JSON.parse(Buffer.from(header,"base64url").toString("utf8")));
 const keysResponse=await fetch("https://www.googleapis.com/oauth2/v3/certs",{cache:"no-store",signal:AbortSignal.timeout(10000)});
 if(!keysResponse.ok)throw new Error("Google signing keys unavailable");
 const keys=z.object({keys:z.array(z.object({kid:z.string(),kty:z.literal("RSA"),n:z.string(),e:z.string()}).passthrough())}).parse(await keysResponse.json());
 const key=keys.keys.find(item=>item.kid===parsedHeader.kid);
 if(!key||!verify("RSA-SHA256",Buffer.from(header+"."+payload),createPublicKey({key:key as JsonWebKey,format:"jwk"}),Buffer.from(signature,"base64url")))throw new Error("Invalid Google signature");
 const claims=claimsSchema.parse(JSON.parse(Buffer.from(payload,"base64url").toString("utf8")));
 const now=Math.floor(Date.now()/1000);
 if(claims.aud!==config.clientId||(claims.azp&&claims.azp!==config.clientId)||claims.nonce!==state.nonce||claims.exp<=now||claims.iat>now+60||claims.iat<now-600)throw new Error("Invalid Google claims");
 return authoritativeGoogleEmail(claims);
}
