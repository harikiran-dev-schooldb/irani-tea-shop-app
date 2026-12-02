import {test} from "node:test";
import assert from "node:assert/strict";
import {checkoutIntent,checkoutFingerprint,readPending} from "../lib/pos-checkout.ts";
const a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222",requestId="33333333-3333-4333-8333-333333333333";
const p={requestId,paymentMode:"cash",total:45,itemCount:3,items:[{id:a,quantity:2,name:"Tea",price:15},{id:b,quantity:1,name:"Tea 2",price:15}],queuedAt:"2026-12-02T08:00:00Z"};
test("checkout fingerprints canonicalize order and reject malformed quantities",()=>{
 assert.equal(checkoutFingerprint(checkoutIntent(p)),checkoutFingerprint(checkoutIntent({...p,items:[...p.items].reverse()})));
 assert.notEqual(checkoutFingerprint(checkoutIntent(p)),checkoutFingerprint(checkoutIntent({...p,paymentMode:"online"})));
 assert.throws(()=>checkoutIntent({...p,items:[{id:a,quantity:1.5}]}));
 assert.throws(()=>checkoutIntent({...p,total:0}));
 assert.throws(()=>checkoutIntent({...p,itemCount:2}));
});
test("persistent queue validates local values and rejects corrupt storage",()=>{
 assert.deepEqual(readPending(JSON.stringify(p)),p);
 assert.equal(readPending(null),null);
 assert.throws(()=>readPending("{"));
 assert.throws(()=>readPending(JSON.stringify({...p,total:44})));
});
