import {test} from "node:test";
import assert from "node:assert/strict";
import {shopNavigation} from "../lib/shop-navigation.ts";
import {canUseView} from "../lib/shop-permissions.ts";
test("all 22 navigation modules use distinct icon components",()=>{assert.equal(shopNavigation.length,22);assert.equal(new Set(shopNavigation.map(x=>x.id)).size,22);assert.equal(new Set(shopNavigation.map(x=>x.icon)).size,22);for(const x of shopNavigation)assert.ok(x.icon);});
test("shared navigation preserves owner-only destinations and cashier scope",()=>{assert.deepEqual(shopNavigation.filter(x=>canUseView("cashier",x.id)).map(x=>x.id),["storefront"]);assert.equal(shopNavigation.filter(x=>canUseView("owner",x.id)).length,22);assert.equal(shopNavigation.filter(x=>canUseView("manager",x.id)).length,14);});
