
import {test} from "node:test";
import assert from "node:assert/strict";
import {receiptTotal,inputPaise,lineRecipeCost,marginStatus} from "../lib/operations-upgrade.ts";
import {zeroAmounts,accountingTotals} from "../lib/accounting.ts";
import {monthlySummary} from "../lib/monthly-report.ts";
import {readFileSync} from "node:fs";
const id="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002";
test("stock receipts validate base quantities, whole ledger rupees and duplicate items",()=>{
 assert.equal(inputPaise("12.35"),1235);
 assert.equal(receiptTotal([{ingredientId:id,quantity:1000,costPaise:6000}]),6000);
 assert.throws(()=>receiptTotal([{ingredientId:id,quantity:1,costPaise:1}]));
 assert.throws(()=>receiptTotal([{ingredientId:id,quantity:1,costPaise:100},{ingredientId:id,quantity:2,costPaise:200}]));
 assert.throws(()=>receiptTotal([{ingredientId:other,quantity:0,costPaise:100}]));
 assert.throws(()=>inputPaise("1e3"));
});
test("linked purchases affect cash movement, not operating result twice",()=>{
 const a={...zeroAmounts(),cashSales:20000,cashExpenses:1000,cashStockPurchases:6000,onlineStockPurchases:2000,cogs:1500};
 const r=accountingTotals(a);assert.equal(r.cashMovement,13000);assert.equal(r.onlineMovement,-2000);assert.equal(r.estimatedResult,17500);assert.equal(r.stockPurchases,8000);
 const m=monthlySummary([{type:"sale",amount:200,paymentMode:"cash"},{type:"expense",amount:80,paymentMode:"online",stockReceipt:true}]);assert.equal(m.cashBalance,200);assert.equal(m.net,120);
});
test("cost snapshots never invent unknown or batch costs",()=>{
 const recipe=[{menuItemId:id,ingredientId:other,quantity:100}];
 assert.equal(lineRecipeCost(id,2,recipe,new Map([[other,{unitCostPaise:6,batchTracked:false}]])),1200);
 assert.equal(lineRecipeCost(id,2,recipe,new Map([[other,{unitCostPaise:6,batchTracked:true}]])),null);
 assert.equal(lineRecipeCost(id,2,[],new Map()),null);
 assert.equal(marginStatus(1500,600).margin,60);
 assert.equal(marginStatus(1500,null).level,"unknown");
});
test("payment confirmation shares guarded status check and health is read only",()=>{
 const src=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 assert.match(src("app/api/online/payment/route.ts"),/checkOnlinePayment\(c.order,payment\)/);
 assert.match(src("app/api/shop/operations/route.ts"),/auth.role!=="owner"/);
 assert.match(src("lib/online-payment-check.ts"),/payment.merchantId!==provider.mid/);
 assert.match(src("lib/online-payment-check.ts"),/where id=.*status='awaiting_payment'/);
 assert.doesNotMatch(src("app/api/health/route.ts"),/export async function (POST|PATCH|DELETE)/);
});

test("payment scheduler is authenticated and explicitly enabled",()=>{const src=readFileSync(new URL("../app/api/cron/payment-status/route.ts",import.meta.url),"utf8");assert.match(src,/timingSafeEqual/);assert.match(src,/PAYTM_AUTO_RECHECK_ENABLED!=="true"/);assert.match(src,/\.limit\(3\)/);assert.doesNotMatch(src,/qr\/create/);});
