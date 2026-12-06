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
test("staff login offers Google only and never forwards a school OTP",()=>{
 const gate=source("components/WhatsAppAuthGate.tsx");
 assert.match(gate,/strategy: "oauth_google"/);
 assert.match(gate,/Continue with Google/);
 assert.doesNotMatch(gate,/email_code|phone_code|sendCode|verifyCode|\/api\/auth\/whatsapp/);
 for(const endpoint of ["send","verify"]){
  const route=source("app/api/auth/whatsapp/"+endpoint+"/route.ts");
  assert.match(route,/status: 410/);
  assert.doesNotMatch(route,/forwardSchoolDbAuth/);
 }
 const callback=source("app/sso-callback/page.tsx");
 assert.match(callback,/transferable=\{false\}/);
 assert.match(callback,/firstFactorUrl="\/login-unavailable"/);
 assert.match(callback,/secondFactorUrl="\/login-unavailable"/);
 assert.match(source("app/api/online/verify/route.ts"),/validOtp/);
});
