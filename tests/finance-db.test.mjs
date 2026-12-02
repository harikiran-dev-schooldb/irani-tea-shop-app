import { test } from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import pg from "pg";
import {PgDialect} from "drizzle-orm/pg-core";
import {supplierPaymentQuery} from "../lib/supplier-payment-query.ts";

test("migration and actual payment query prevent concurrent overpayments and duplicate writes", async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:4});
 const ingredientId=randomUUID(),purchaseId=randomUUID(),invoiceId=randomUUID();
 try{
  await pool.query("INSERT INTO ingredients(id,name,unit) VALUES($1,$2,'g')",[ingredientId,"Test "+ingredientId]);
  await pool.query("INSERT INTO ingredient_purchases(id,ingredient_id,quantity,total_cost_paise,supplier) VALUES($1,$2,100,10000,'Test supplier')",[purchaseId,ingredientId]);
  await pool.query("INSERT INTO supplier_invoices(id,purchase_id,supplier,amount_paise,invoice_date,recorded_by) VALUES($1,$2,'Test supplier',10000,'2026-12-01','test')",[invoiceId,purchaseId]);
  const dialect=new PgDialect();
  async function pay(id,amountPaise,businessDate="2026-12-02"){
    const q=dialect.sqlToQuery(supplierPaymentQuery({id,invoiceId,amountPaise,businessDate,paymentMode:"cash",note:"test",recordedBy:"test"}));
    return pool.query(q.sql,q.params);
  }
  const id1=randomUUID(),id2=randomUUID();
  const pair=await Promise.all([pay(id1,6000),pay(id2,6000)]);
  assert.equal(pair.reduce((n,r)=>n+r.rowCount,0),1);
  const id=pair[0].rowCount===1?id1:id2;
  // Duplicate when enough funds remain must roll back even if the conditional UPDATE succeeds.
  await assert.rejects(pay(id,1000),error=>error.code==="23505");
  assert.equal((await pay(randomUUID(),1000,"2026-11-30")).rowCount,0);
  assert.equal((await pay(randomUUID(),4001)).rowCount,0);
  assert.equal((await pay(randomUUID(),4000)).rowCount,1);
  const balance=await pool.query("SELECT paid_paise FROM supplier_invoices WHERE id=$1",[invoiceId]);
  const rows=await pool.query("SELECT count(*)::int AS count,sum(amount_paise)::int AS paid FROM supplier_payments WHERE invoice_id=$1",[invoiceId]);
  assert.equal(balance.rows[0].paid_paise,10000);
  assert.deepEqual(rows.rows[0],{count:2,paid:10000});
 }finally{
  await pool.query("DELETE FROM supplier_payments WHERE invoice_id=$1",[invoiceId]);
  await pool.query("DELETE FROM supplier_invoices WHERE id=$1",[invoiceId]);
  await pool.query("DELETE FROM ingredient_purchases WHERE id=$1",[purchaseId]);
  await pool.query("DELETE FROM ingredients WHERE id=$1",[ingredientId]);
  await pool.end();
 }
});
