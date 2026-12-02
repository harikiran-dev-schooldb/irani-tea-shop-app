import {test} from "node:test";
import assert from "node:assert/strict";
import {zeroAmounts,addAmounts,accountingTotals,parseClosingPaise} from "../lib/accounting.ts";
import {canUseView} from "../lib/shop-permissions.ts";
test("consolidated amounts classify capital, supplier payments and payroll without adding liabilities to profit",()=>{
 const a={...zeroAmounts(),cashSales:100000,onlineSales:50000,cashExpenses:10000,onlineExpenses:5000,cashInvestments:20000,onlineWithdrawals:10000,cashSuppliers:15000,cashSalaries:12000,onlineSalaries:8000,cashAdvances:2000,cogs:30000,wastage:1000};
 const result=accountingTotals(a);
 assert.equal(result.cashMovement,81000);
 assert.equal(result.onlineMovement,27000);
 assert.equal(result.combinedMovement,108000);
 assert.equal(result.estimatedResult,84000);
 assert.equal(addAmounts([a,a]).cashSales,200000);
 assert.equal(parseClosingPaise("123.45"),12345);
 assert.equal(parseClosingPaise("0"),0);
 for(const bad of ["-1","1.001","Infinity","1e3"])assert.throws(()=>parseClosingPaise(bad));
 assert.equal(canUseView("owner","accounting"),true);assert.equal(canUseView("manager","accounting"),false);assert.equal(canUseView("cashier","accounting"),false);
});
