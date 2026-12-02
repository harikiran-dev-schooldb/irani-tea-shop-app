import { test } from "node:test";
import assert from "node:assert/strict";
import { businessDateKey, monthKey, monthLabel, scopeMonth, monthlySummary, monthlyDays } from "../lib/monthly-report.ts";
const tx = (id, createdAt, type, paymentMode, amount) => ({ id, createdAt, type, paymentMode, amount, note: "", category: "test" });
const transactions = [
  tx("a", "2026-11-30T18:29:59Z", "sale", "cash", 900),
  tx("b", "2026-11-30T18:30:00Z", "sale", "cash", 200),
  tx("c", "2026-12-01T02:00:00Z", "sale", "online", 300),
  tx("d", "2026-12-02T02:00:00Z", "expense", "cash", 100),
  tx("e", "2026-12-31T18:30:00Z", "sale", "cash", 500),
];
test("IST boundary and month labels", () => {
  assert.equal(businessDateKey(transactions[0].createdAt), "2026-11-30");
  assert.equal(monthKey(transactions[1].createdAt), "2026-12");
  assert.equal(monthKey(transactions[4].createdAt), "2027-01");
  assert.equal(monthLabel("2026-12"), "December 2026");
});
test("monthly scope preserves menu and filters related rows", () => {
  const data = { menu: [{ id: "menu" }], orders: [{id:"old",createdAt:transactions[0].createdAt},{id:"new",createdAt:transactions[1].createdAt}], orderItems:[{orderId:"old"},{orderId:"new"}], transactions, closings:[{businessDate:"2026-11-30"},{businessDate:"2026-12-01"}] };
  const scoped = scopeMonth(data,"2026-12");
  assert.deepEqual(scoped.transactions.map(x=>x.id),["b","c","d"]);
  assert.deepEqual(scoped.orderItems,[{orderId:"new"}]);
  assert.deepEqual(scoped.closings,[{businessDate:"2026-12-01"}]);
  assert.equal(scoped.menu,data.menu);
  assert.deepEqual(monthlySummary(scoped.transactions),{cash:200,online:300,sales:500,expenses:100,cashBalance:100,net:400,saleCount:2});
});
test("daily totals reconcile, zero days included, leap months handled", () => {
  const days = monthlyDays(transactions,"2026-12","2026-12-03");
  assert.equal(days.length,3);
  assert.equal(days[2].sales,0);
  assert.equal(days.reduce((s,d)=>s+d.net,0),400);
  assert.equal(monthlyDays([],"2024-02","2026-12-03").length,29);
  assert.equal(monthlyDays([],"2025-02","2026-12-03").length,28);
});
