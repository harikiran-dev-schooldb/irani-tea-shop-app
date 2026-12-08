
import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import pg from "pg";
import {PgDialect} from "drizzle-orm/pg-core";
import {accountingDailyQuery} from "../lib/accounting-query.ts";
test("stock receipt atomicity, retry protection and linked spending classification",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:4});const c=await pool.connect();const item=randomUUID(),receipt=randomUUID(),bad=randomUUID(),other=randomUUID();
 const dialect=new PgDialect();const run=async q=>{const x=dialect.sqlToQuery(q);return c.query(x.sql,x.params);};
 const save=(client,id,lines,fingerprint="same")=>client.query("select record_stock_expense($1,'test',$2,'Supplier','','cash',$3::jsonb,null,null)",[id,fingerprint,JSON.stringify(lines)]);
 const lines=[{ingredientId:item,quantity:1000,costPaise:6000}];
 try{
 await c.query("BEGIN");
 await c.query("insert into ingredients(id,name,unit) values($1,$2,'ml')",[item,"Stock test "+item]);
 await save(c,receipt,lines);await save(c,receipt,lines);
 const r=(await c.query("select stock_qty,unit_cost_paise from ingredients where id=$1",[item])).rows[0];assert.equal(r.stock_qty,1000);assert.equal(r.unit_cost_paise,6);
 assert.equal((await c.query("select count(*)::int as n from transactions where id=$1 and stock_receipt",[receipt])).rows[0].n,1);
 assert.equal((await c.query("select count(*)::int as n from ingredient_purchases where ingredient_id=$1",[item])).rows[0].n,1);
 await c.query("savepoint mismatch");await assert.rejects(save(c,receipt,lines,"changed"));await c.query("rollback to savepoint mismatch");
 await c.query("savepoint invalid");await assert.rejects(save(c,bad,[{...lines[0],costPaise:1}]));await c.query("rollback to savepoint invalid");
 await c.query("savepoint unknown");await assert.rejects(save(c,bad,[...lines,{ingredientId:other,quantity:1,costPaise:100}]));await c.query("rollback to savepoint unknown");
 assert.equal((await c.query("select stock_qty from ingredients where id=$1",[item])).rows[0].stock_qty,1000);
 await c.query("savepoint edit");await assert.rejects(c.query("update transactions set amount=1 where id=$1",[receipt]));await c.query("rollback to savepoint edit");
 await c.query("savepoint remove");await assert.rejects(c.query("delete from transactions where id=$1",[receipt]));await c.query("rollback to savepoint remove");
 const dates=(await c.query("select (now() at time zone 'Asia/Kolkata')::date::text as first,((now() at time zone 'Asia/Kolkata')::date+1)::text as next")).rows[0];
 const day=(await run(accountingDailyQuery(dates.first,dates.next))).rows[0];assert.ok(Number(day.cashStockPurchases)>=6000);
 }finally{await c.query("ROLLBACK");c.release();await pool.end();}
});
