import {test} from "node:test";
import assert from "node:assert/strict";
import {normalizeMembershipCode,pointsForSale,availablePoints} from "../lib/loyalty.ts";
import {canUseView} from "../lib/shop-permissions.ts";
test("loyalty rules, refunded points and staff access",()=>{
 assert.equal(normalizeMembershipCode("abcd-1234-efab"),"ABCD1234EFAB");
 assert.throws(()=>normalizeMembershipCode("12345"));
 assert.equal(pointsForSale(99),9);assert.equal(pointsForSale(9),0);
 assert.equal(availablePoints(15,10,10),-5);
 assert.equal(canUseView("cashier","loyalty"),false);assert.equal(canUseView("manager","loyalty"),true);
});
