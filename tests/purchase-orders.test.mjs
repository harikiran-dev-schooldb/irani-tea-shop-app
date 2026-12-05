import {test} from "node:test";
import assert from "node:assert/strict";
import {netSuggestion,validQuantity,isOpenOrder} from "../lib/purchase-orders.ts";
import {canUseView} from "../lib/shop-permissions.ts";
test("pending incoming stock reduces new replenishment; owner only",()=>{assert.equal(netSuggestion(50,20),30);assert.equal(netSuggestion(50,80),0);assert.equal(netSuggestion(12.5,0),13);assert.equal(validQuantity("15"),15);assert.throws(()=>validQuantity("1.2"));assert.throws(()=>validQuantity(0));assert.equal(isOpenOrder("partial"),true);assert.equal(isOpenOrder("draft"),false);assert.equal(canUseView("manager","purchase-orders"),false);assert.equal(canUseView("owner","purchase-orders"),true);});
