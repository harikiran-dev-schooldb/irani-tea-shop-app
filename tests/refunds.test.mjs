import {test} from "node:test";
import assert from "node:assert/strict";
import {validateRefundInput} from "../lib/refunds.ts";
import {monthlySummary} from "../lib/monthly-report.ts";
import {canUseView} from "../lib/shop-permissions.ts";
const base={orderId:"11111111-1111-4111-8111-111111111111",amount:45,paymentMode:"cash",reason:"Customer returned unopened items",restock:true,confirmed:true,reference:""};
test("refund confirmation and reference are required",()=>{
 assert.equal(validateRefundInput(base).amount,45);
 assert.throws(()=>validateRefundInput({...base,confirmed:false}));
 assert.throws(()=>validateRefundInput({...base,paymentMode:"online"}));
 assert.throws(()=>validateRefundInput({...base,amount:-45}));
 assert.equal(validateRefundInput({...base,paymentMode:"online",reference:"UPI-REF"}).reference,"UPI-REF");
 assert.equal(canUseView("cashier","refunds"),false);assert.equal(canUseView("manager","refunds"),false);assert.equal(canUseView("owner","refunds"),true);
});
test("refund lowers net sales and only the original payment-mode balance",()=>{
 const tx=(amount,paymentMode,type="sale")=>({amount,paymentMode,type});
 assert.deepEqual(monthlySummary([tx(100,"cash"),tx(90,"online"),tx(-40,"online"),tx(10,"cash","expense")]),{cash:100,online:50,sales:150,expenses:10,cashBalance:90,net:140,saleCount:2});
 assert.equal(monthlySummary([tx(-45,"cash")]).cashBalance,-45);
});
