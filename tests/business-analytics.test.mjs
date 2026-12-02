import {test} from "node:test";
import assert from "node:assert/strict";
import {monthBounds} from "../lib/monthly-report.ts";
import {forecastStock,financialMetrics,percentChange} from "../lib/business-analytics.ts";
test("complete month bounds are exclusive in IST",()=>{
 const b=monthBounds("2026-12");
 assert.equal(b.start.toISOString(),"2026-11-30T18:30:00.000Z");
 assert.equal(b.end.toISOString(),"2026-12-31T18:30:00.000Z");
 assert.throws(()=>monthBounds("2026-13"));
});
test("stock forecast handles zero usage and reorder threshold",()=>{
 const f=forecastStock({id:"m",name:"Milk",unit:"ml",stock:300,reorderAt:200,used:2800});
 assert.equal(f.daily,100);assert.equal(f.daysLeft,3);assert.equal(f.suggested,400);
 const empty=forecastStock({id:"m",name:"Milk",unit:"ml",stock:50,reorderAt:200,used:0});
 assert.equal(empty.daysLeft,null);assert.equal(empty.suggested,150);
});
test("estimated profit and average sales distinguish net from profit",()=>{
 const m={month:"2026-12",sales:1000,cash:600,online:400,expenses:200,cogs:300,wastage:50,purchases:700,saleCount:10,orders:8};
 assert.deepEqual(financialMetrics(m),{net:800,profit:450,margin:45,averageSale:100});
 assert.equal(percentChange(100,0),null);
 assert.equal(percentChange(120,100),20);
});
