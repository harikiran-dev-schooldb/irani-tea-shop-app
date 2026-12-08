import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("customer storefront integrates account endpoints and separates signin from checkout",()=>{
 const ui=source("components/OnlineStorefront.tsx");
 assert.match(ui,/purpose:"signin"/);
 assert.match(ui,/method:"DELETE",cache:"no-store"/);
 assert.match(ui,/fetch\("\/api\/online\/account",\{cache:"no-store"\}\)/);
 assert.match(ui,/account\.phone===phone/);
 assert.match(ui,/canCheckout=signedIn\|\|!!proof/);
 assert.match(ui,/sessionStorage\.removeItem\(trackingKey\)/);
 assert.match(ui,/paymentAction\("create",id\)/);
 assert.match(ui,/token=tracking\?\.id\?\?code/);
});
test("runtime and lockfile pin the same Node major",()=>{
 assert.equal(JSON.parse(source("package.json")).engines.node,"24.x");
 assert.equal(JSON.parse(source("package-lock.json")).packages[""].engines.node,"24.x");
});
