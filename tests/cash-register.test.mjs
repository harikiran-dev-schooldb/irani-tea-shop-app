import {test} from "node:test";
import assert from "node:assert/strict";
import {countedPaise,cashEntryTotals,previousBusinessDate} from "../lib/cash-register.ts";
test("denominations use exact paise and reject negative or fractional counts",()=>{assert.equal(countedPaise({500:"2",20:"3",1:"4"}),106400);assert.throws(()=>countedPaise({10:"-1"}));assert.throws(()=>countedPaise({10:"1.5"}));});
test("cash receipts and payments include refunds with negative amounts",()=>{assert.deepEqual(cashEntryTotals([{amountPaise:10000},{amountPaise:-2000},{amountPaise:-500}]),{received:10000,paid:2500,movement:7500});assert.throws(()=>cashEntryTotals([{amountPaise:0.5}]));});
test("previous business date crosses month and year",()=>{assert.equal(previousBusinessDate("2026-01-01"),"2025-12-31");assert.equal(previousBusinessDate("2026-03-01"),"2026-02-28");});
