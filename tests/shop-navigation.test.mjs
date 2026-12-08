import {test} from "node:test";
import assert from "node:assert/strict";
import {shopNavigation} from "../lib/shop-navigation.ts";
import {canUseView} from "../lib/shop-permissions.ts";
test("all 22 navigation modules use distinct icon components",()=>{assert.equal(shopNavigation.length,22);assert.equal(new Set(shopNavigation.map(x=>x.id)).size,22);assert.equal(new Set(shopNavigation.map(x=>x.icon)).size,22);for(const x of shopNavigation)assert.ok(x.icon);});
test("shared navigation preserves owner-only destinations and cashier scope",()=>{assert.deepEqual(shopNavigation.filter(x=>canUseView("cashier",x.id)).map(x=>x.id),["storefront"]);assert.equal(shopNavigation.filter(x=>canUseView("owner",x.id)).length,22);assert.equal(shopNavigation.filter(x=>canUseView("manager",x.id)).length,14);});

import {readFileSync} from "node:fs";
test("sidebar footer is removed and account actions stay in the header",()=>{
 const page=readFileSync(new URL("../app/page.tsx",import.meta.url),"utf8");
 const sidebar=page.slice(page.indexOf('<aside id="workspace-navigation"'),page.indexOf("</aside>",page.indexOf('<aside id="workspace-navigation"')));
 assert.match(sidebar,/className="side-nav"/);
 assert.doesNotMatch(sidebar,/className="(?:shop-status|settings-row|owner-card)"/);
 const header=page.slice(page.indexOf('<header className="topbar">'),page.indexOf("</header>",page.indexOf('<header className="topbar">')));
 assert.match(header,/className="profile-trigger"/);
 assert.match(header,/handleSignOut\(\)/);
 assert.match(header,/ownerName/);
 assert.match(header,/ownerRole/);
});
