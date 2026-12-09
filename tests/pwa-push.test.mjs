import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,verify} from "node:crypto";
import {pushConfig,pushEndpoint,endpointHash,vapidAuthorization} from "../lib/pwa-push-crypto.ts";
test("push provider allowlist blocks SSRF, credentials and lookalikes",()=>{
 for(const value of ["http://fcm.googleapis.com/a","https://localhost/a","https://fcm.googleapis.com.evil.test/a","https://user@fcm.googleapis.com/a","https://fcm.googleapis.com:444/a","https://127.0.0.1/a","https://web.push.apple.com/#a"])assert.equal(pushEndpoint(value),null);
 assert.equal(pushEndpoint("https://web.push.apple.com/a"),"https://web.push.apple.com/a");
 assert.equal(endpointHash("abc").length,64);
});
test("VAPID uses valid P-256 signature and provider origin",()=>{
 const {privateKey,publicKey}=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
 const config=pushConfig({PWA_VAPID_PRIVATE_JWK:JSON.stringify(privateKey.export({format:"jwk"})),PWA_VAPID_SUBJECT:"mailto:owner@example.com"});
 assert.ok(config);assert.equal(Buffer.from(config.publicKey,"base64url").length,65);
 const header=vapidAuthorization("https://fcm.googleapis.com/a",config,0);
 const token=header.split("t=")[1].split(",")[0],parts=token.split(".");
 assert.deepEqual(JSON.parse(Buffer.from(parts[1],"base64url")),{aud:"https://fcm.googleapis.com",exp:3600,sub:"mailto:owner@example.com"});
 assert.ok(verify("sha256",Buffer.from(parts.slice(0,2).join(".")),{key:publicKey,dsaEncoding:"ieee-p1363"},Buffer.from(parts[2],"base64url")));
});
