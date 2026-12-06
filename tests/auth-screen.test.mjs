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
