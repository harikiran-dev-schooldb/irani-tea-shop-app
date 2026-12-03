import {test} from "node:test";
import assert from "node:assert/strict";
import {addDays,dateSeries,forecastDemand,stockPlan} from "../lib/smart-business.ts";
test("date series fills zero dates and excludes the current day",()=>{
 assert.deepEqual(dateSeries("2026-11-30","2026-12-03",[{date:"2026-12-01",value:20},{date:"2026-12-03",value:999}]),[{date:"2026-11-30",value:0},{date:"2026-12-01",value:20},{date:"2026-12-02",value:0}]);
});
test("sparse history suppresses forecasts but retains stock threshold alerts",()=>{
 const f=forecastDemand([{date:"2026-12-01",value:100}],"2026-12-02");
 assert.equal(f.days[0].estimate,null);assert.equal(f.wape,null);
 assert.deepEqual(stockPlan(2,5,f),{required:null,daily:null,daysLeft:null,suggested:3,status:"low"});
});
test("weekday estimates and walk-forward validation use completed days only",()=>{
 const first="2026-11-05",asOf=addDays(first,28);
 const history=Array.from({length:28},(_,i)=>({date:addDays(first,i),value:(i%7+1)*10}));
 const f=forecastDemand([...history,{date:asOf,value:99999}],asOf);
 assert.equal(f.days[0].estimate,10);assert.equal(f.days[0].method,"weekday");assert.equal(f.days[6].estimate,70);
 assert.equal(f.historyDays,28);assert.equal(f.wape,0);assert.equal(stockPlan(100,5,f).suggested,180);
});
test("no negative demand or fake observed accuracy",()=>{
 const f=forecastDemand(dateSeries("2026-11-01","2026-11-10",[{date:"2026-11-03",value:-2}]),"2026-11-10");
 assert.equal(f.days[0].estimate,null);assert.equal(f.wape,null);
});
