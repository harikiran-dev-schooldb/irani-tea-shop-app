import {test} from "node:test";
import assert from "node:assert/strict";
import {resolveShopRole,canUseShopAction,canUseView} from "../lib/shop-permissions.ts";
import {validShift,workedMinutes,payrollTotals} from "../lib/staff.ts";
test("owner, legacy manager, linked cashier and deactivation boundaries",()=>{
 const base={legacyAllowed:false,explicitOwner:false,staffEnabled:true};
 assert.equal(resolveShopRole({...base,staff:{role:"cashier",active:true}}),"cashier");
 assert.equal(resolveShopRole({...base,legacyAllowed:true,staff:{role:"cashier",active:false}}),null);
 assert.equal(resolveShopRole({...base,legacyAllowed:true,staff:{role:"employee",active:true}}),null);
 assert.equal(resolveShopRole({...base,legacyAllowed:true,explicitOwner:true,staff:{role:"cashier",active:false}}),"owner");
 assert.equal(resolveShopRole({...base,explicitOwner:true}),null);
 assert.equal(resolveShopRole({...base,staffEnabled:false,staff:{role:"cashier",active:true}}),null);
 assert.equal(resolveShopRole({...base,legacyAllowed:true}),"manager");
 for(const action of ["sale","expense","order-delete","transaction-update","menu-toggle","daily-closing","order-status"])assert.equal(canUseShopAction("cashier",action),false);
 assert.equal(canUseShopAction("cashier","order"),true);
 assert.equal(canUseView("cashier","finance"),false);
 assert.equal(canUseView("manager","staff"),false);
 assert.equal(canUseView(undefined,"dashboard"),false);
});
test("shift and payroll helpers",()=>{
 assert.deepEqual(validShift("22:00","06:00"),{shiftStart:"22:00",shiftEnd:"06:00"});
 assert.throws(()=>validShift("24:00","06:00"));
 assert.equal(workedMinutes("2026-12-01T18:00:00Z","2026-12-02T02:00:00Z"),480);
 assert.deepEqual(payrollTotals([{staffId:"1",kind:"salary",amountPaise:10000},{staffId:"1",kind:"advance",amountPaise:5000},{staffId:"2",kind:"salary",amountPaise:100}], "1"),{salary:10000,advance:5000});
});
