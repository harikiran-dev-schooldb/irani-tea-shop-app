import {test} from "node:test";
import assert from "node:assert/strict";
import {batchStatus,usableQuantity,validExpiry} from "../lib/batch-inventory.ts";
test("expiry date and unknown expiry policy",()=>{
 const today="2026-12-03";assert.equal(batchStatus({remainingQty:2,expiresOn:"2026-12-02"},today),"expired");assert.equal(batchStatus({remainingQty:2,expiresOn:today},today),"expiring");assert.equal(batchStatus({remainingQty:2,expiresOn:null},today),"undated");assert.equal(usableQuantity([{remainingQty:2,expiresOn:"2026-12-02"},{remainingQty:3,expiresOn:today}],today),3);assert.throws(()=>validExpiry("2026-02-30",today));assert.throws(()=>validExpiry("2026-12-02",today));assert.equal(validExpiry("2026-12-02",today,true),"2026-12-02");
});
