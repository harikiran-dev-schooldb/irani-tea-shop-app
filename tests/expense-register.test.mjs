import {test} from "node:test";
import assert from "node:assert/strict";
import {expensePaymentMode,expenseTotals,expenseCsvCell} from "../lib/expense-register.ts";
test("expense payment selection is explicit",()=>{assert.equal(expensePaymentMode("cash"),"cash");assert.equal(expensePaymentMode("online"),"online");for(const v of [undefined,null,"","upi","credit"])assert.throws(()=>expensePaymentMode(v));});
test("expense totals split cash and online and count stock only once",()=>{assert.deepEqual(expenseTotals([{type:"expense",amount:400,paymentMode:"cash"},{type:"expense",amount:600,paymentMode:"online",stockReceipt:true},{type:"sale",amount:5000,paymentMode:"cash"}]),{cash:400,online:600,total:1000,stock:600,count:2});});
test("CSV protects formula-like text and preserves quotes",()=>{assert.equal(expenseCsvCell("=1+1"),"\"'=1+1\"");assert.equal(expenseCsvCell('Milk, "tea"'),'"Milk, ""tea"""');assert.equal(expenseCsvCell(120),"120");});
