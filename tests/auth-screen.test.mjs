import {test} from "node:test";
import assert from "node:assert/strict";
import {authScreen} from "../lib/auth-screen.ts";
test("refresh never shows sign-in while session state is unknown",()=>{
 for(const loaded of [false,undefined])for(const signedIn of [true,false,undefined])for(const signInLoaded of [true,false,undefined])assert.equal(authScreen(loaded,signedIn,signInLoaded),"loading");
 assert.equal(authScreen(true,undefined,true),"loading");
 assert.equal(authScreen(true,false,false),"loading");
 assert.equal(authScreen(true,false,undefined),"loading");
});
test("confirmed session opens workspace; confirmed signed-out state alone opens login",()=>{
 assert.equal(authScreen(true,true,false),"workspace");
 assert.equal(authScreen(true,true,true),"workspace");
 assert.equal(authScreen(true,false,true),"login");
 assert.equal(authScreen(true,false,true,true),"loading");
 assert.equal(authScreen(true,true,true,true),"workspace");
});

import {readFileSync} from "node:fs";
const source=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
import {authoritativeGoogleEmail,uniqueExistingGoogleAccount} from "../lib/shop-google-policy.ts";
test("Google identity must be verified and authoritative",()=>{
 assert.equal(authoritativeGoogleEmail({email:"USER@GMAIL.COM",email_verified:true}),"user@gmail.com");
 assert.equal(authoritativeGoogleEmail({email:"user@example.com",email_verified:true,hd:"example.com"}),"user@example.com");
 assert.equal(authoritativeGoogleEmail({email:"user@gmail.com",email_verified:false}),null);
 assert.equal(authoritativeGoogleEmail({email:"user@example.com",email_verified:true}),null);
});
test("only a unique existing Clerk account with a verified matching email may sign in",()=>{
 const verified={emailAddresses:[{emailAddress:"user@gmail.com",verification:{status:"verified"}}]};
 const unverified={emailAddresses:[{emailAddress:"user@gmail.com",verification:{status:"unverified"}}]};
 assert.equal(uniqueExistingGoogleAccount([verified],"user@gmail.com"),verified);
 assert.equal(uniqueExistingGoogleAccount([unverified],"user@gmail.com"),null);
 assert.equal(uniqueExistingGoogleAccount([verified,verified],"user@gmail.com"),null);
});
test("staff login uses direct Google OAuth, not SchoolDB OTP or Clerk social connection",()=>{
 const gate=source("components/WhatsAppAuthGate.tsx");
 assert.match(gate,/\/api\/auth\/google\/start/);
 assert.doesNotMatch(gate,/authenticateWithRedirect|email_code|phone_code|sendCode|verifyCode/);
 for(const endpoint of ["send","verify"])assert.match(source("app/api/auth/whatsapp/"+endpoint+"/route.ts"),/status: 410/);
 const callback=source("app/api/auth/google/callback/route.ts");
 assert.match(callback,/uniqueExistingGoogleAccount/);
 assert.match(callback,/resolveExistingShopUserRole/);
 assert.doesNotMatch(callback,/createUser\(/);
 assert.match(source("app/sso-callback/page.tsx"),/strategy:"ticket"/);
});
test("customer WhatsApp OTP remains separate and uses purpose-bound verification",()=>{
 const route=source("app/api/online/verify/route.ts");
 assert.match(route,/await verifyOtp\(phone,id,code,purpose\)/);
 assert.match(route,/if\(!verified\)return reply/);
 assert.match(route,/purpose==="checkout"\?issueProof\(phone,id\)/);
 const verification=source("lib/customer-verification.ts");
 assert.match(verification,/eq\(customerOtpChallenges\.purpose,purpose\)/);
 assert.match(verification,/isNull\(customerOtpChallenges\.consumedAt\)/);
 assert.match(verification,/consumedAt:now/);
 assert.match(verification,/lt\(customerOtpChallenges\.attempts,5\)/);
});
