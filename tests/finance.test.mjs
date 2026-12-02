import {test} from "node:test";
import assert from "node:assert/strict";
import {parsePaise,validDate,financeTotals} from "../lib/finance.ts";
test("money parses exactly and rejects invalid amounts",()=>{
 assert.equal(parsePaise("123.45"),12345);assert.equal(parsePaise("0.01"),1);assert.equal(parsePaise("20.1"),2010);
 for(const bad of ["0","-1","1.001","1e3","Infinity","99999999",null])assert.throws(()=>parsePaise(bad));
});
test("reject invalid calendar dates",()=>{assert.equal(validDate("2024-02-29"),"2024-02-29");assert.throws(()=>validDate("2025-02-29"));assert.throws(()=>validDate("2026-13-01"));});
test("capital and supplier payments remain separate, current outstanding is not monthly profit",()=>{
 const data={capital:[{kind:"investment",amountPaise:100000,paymentMode:"cash"},{kind:"withdrawal",amountPaise:20000,paymentMode:"online"}],invoices:[{amountPaise:50000,paidPaise:20000,dueDate:"2026-12-01"},{amountPaise:10000,paidPaise:10000,dueDate:"2026-11-01"}],payments:[{amountPaise:20000,paymentMode:"cash"}]};
 assert.deepEqual(financeTotals(data,"2026-12-02"),{invested:100000,withdrawn:20000,supplierPaid:20000,outstanding:30000,overdue:30000,cashMovement:80000,netCapital:80000});
});
