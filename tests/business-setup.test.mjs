
import {test} from "node:test";
import assert from "node:assert/strict";
import {convertQuantity,openingCost,parseStockCsv,catalogue} from "../lib/business-setup.ts";
import {readFileSync} from "node:fs";
test("exact unit conversion and opening value",()=>{assert.equal(convertQuantity("1.25","l","ml"),1250);assert.equal(convertQuantity("2","kg","g"),2000);assert.equal(convertQuantity("3","pack","pcs",24),72);assert.throws(()=>convertQuantity("1.5","pcs","pcs"));assert.throws(()=>convertQuantity("1","kg","ml"));assert.equal(openingCost("60",1000),6);assert.throws(()=>openingCost("0",1000));assert.equal(catalogue.length,12);});
test("CSV preview accepts quoted names and rejects duplicate and invalid rows",()=>{const h="name,unit,quantity,opening_value_rupees,reorder_at\n";assert.deepEqual(parseStockCsv(h+'"Tea, special",g,1000,800,100\r\n'),[{name:"Tea, special",unit:"g",quantity:1000,unitCostPaise:80,reorderAt:100}]);assert.throws(()=>parseStockCsv(h+"Milk,ml,1,10,0\nmilk,ml,1,10,0"));assert.throws(()=>parseStockCsv(h+"=SUM(1),ml,1,10,0"));});

test("daily automation remains idempotent and invoices remain manual",()=>{const src=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");assert.match(src("lib/business-automation.ts"),/on conflict\(business_date\) do nothing/);assert.doesNotMatch(src("components/OperationsCentre.tsx"),/business-ai|scanConsent/);assert.doesNotMatch(src("components/BusinessSetup.tsx"),/business-ai|AI assistant/);});

test("cash and online expenses retain their payment mode",()=>{const route=readFileSync(new URL("../app/api/shop/route.ts",import.meta.url),"utf8");assert.doesNotMatch(route,/paymentMode: type === "sale" \? paymentMode\(payload.paymentMode\) : "cash"/);const ui=readFileSync(new URL("../app/page.tsx",import.meta.url),"utf8");assert.match(ui,/Recorded POS cash movement/);assert.match(ui,/UPI \/ bank expenses/);});
