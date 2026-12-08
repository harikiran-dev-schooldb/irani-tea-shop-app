import {test} from "node:test";
import assert from "node:assert/strict";
import {shopNavigation,shopNavigationGroups,navigationGroupFor} from "../lib/shop-navigation.ts";
import {canUseView} from "../lib/shop-permissions.ts";
test("all 25 navigation modules use distinct icon components",()=>{assert.equal(shopNavigation.length,25);assert.equal(new Set(shopNavigation.map(x=>x.id)).size,25);assert.equal(new Set(shopNavigation.map(x=>x.icon)).size,25);for(const x of shopNavigation)assert.ok(x.icon);});
test("shared navigation preserves owner-only destinations and cashier scope",()=>{assert.deepEqual(shopNavigation.filter(x=>canUseView("cashier",x.id)).map(x=>x.id),["storefront"]);assert.equal(shopNavigation.filter(x=>canUseView("owner",x.id)).length,25);assert.equal(shopNavigation.filter(x=>canUseView("manager",x.id)).length,15);assert.equal(canUseView("manager","cash-register"),false);assert.equal(canUseView("owner","cash-register"),true);});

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

test("navigation categories cover all destinations once and resolve breadcrumbs",()=>{
 const ids=shopNavigationGroups.flatMap(group=>[...group.ids]);
 assert.equal(ids.length,shopNavigation.length);
 assert.equal(new Set(ids).size,ids.length);
 assert.deepEqual([...ids].sort(),shopNavigation.map(item=>item.id).sort());
 for(const role of ["owner","manager","cashier"]){
   assert.deepEqual(ids.filter(id=>canUseView(role,id)).sort(),shopNavigation.filter(item=>canUseView(role,item.id)).map(item=>item.id).sort());
 }
 for(const id of ids)assert.ok(navigationGroupFor(id)?.ids.includes(id));
});
test("group controls and command search remain connected to existing navigation",()=>{
 const page=readFileSync(new URL("../app/page.tsx",import.meta.url),"utf8");
 assert.match(page,/shopNavigationGroups\.map/);
 assert.match(page,/aria-expanded=\{expanded\}/);
 assert.match(page,/aria-controls=\{"nav-group-"\+group\.id\}/);
 assert.match(page,/onClick=\{\(\)=>toggleGroup\(group\.id\)\}/);
 assert.match(page,/currentGroup\?\.label/);
 assert.match(page,/setSearchOpen\(true\)/);
});
