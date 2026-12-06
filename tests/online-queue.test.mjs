import {test} from "node:test";
import assert from "node:assert/strict";
import {comparePriority,dueAt,isKitchenOrder,kitchenTiming,needsAttention,waitingMinutes} from "../lib/online-queue.ts";
const now=Date.parse("2026-12-06T12:00:00Z");
const at=minutes=>new Date(now+minutes*60000).toISOString();
const order=(status,overrides={})=>({status,createdAt:at(-10),scheduledFor:null,estimatedReadyAt:null,...overrides});
test("kitchen excludes unaccepted, unpaid and finished orders",()=>{
 for(const s of ["pending","awaiting_payment","ready","out_for_delivery","completed","cancelled"])assert.equal(isKitchenOrder(order(s)),false);
 for(const s of ["accepted","preparing"])assert.equal(isKitchenOrder(order(s)),true);
});
test("scheduled orders respect requested time and move into production at prep window",()=>{
 const o=order("accepted",{scheduledFor:at(60),estimatedReadyAt:at(10)});
 assert.equal(dueAt(o,20),now+60*60000);
 assert.equal(kitchenTiming(o,now,20).upcoming,true);
 assert.equal(kitchenTiming(o,now+40*60000,20).upcoming,false);
 assert.equal(kitchenTiming({...o,status:"preparing"},now,20).upcoming,false);
});
test("only pending requests and overdue kitchen tickets need attention",()=>{
 assert.equal(waitingMinutes(order("pending"),now),10);
 assert.equal(needsAttention(order("pending",{createdAt:at(-4)}),now,20),false);
 assert.equal(needsAttention(order("pending"),now,20),true);
 assert.equal(needsAttention(order("preparing",{estimatedReadyAt:at(-1)}),now,20),true);
 assert.equal(needsAttention(order("ready",{estimatedReadyAt:at(-1)}),now,20),false);
 assert.equal(kitchenTiming(order("accepted",{estimatedReadyAt:at(5)}),now,20).dueSoon,true);
});
test("priority shows oldest incoming requests, then overdue kitchen tickets",()=>{
 const old=order("pending",{createdAt:at(-15)}),recent=order("pending",{createdAt:at(-1)}),late=order("preparing",{estimatedReadyAt:at(-3)}),normal=order("accepted",{estimatedReadyAt:at(8)});
 assert.deepEqual([normal,recent,late,old].sort((a,b)=>comparePriority(a,b,now,20)),[old,recent,late,normal]);
});
