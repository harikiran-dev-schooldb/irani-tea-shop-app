import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import pg from "pg";
import {PgDialect} from "drizzle-orm/pg-core";
import {reconciliationQuery} from "../lib/reconciliation-query.ts";
test("credit imports, duplicate conflict rollback, exact matches, guard and auditable unmatch",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL}),c=await pool.connect(),account="test-"+randomUUID().slice(0,8),s=randomUUID(),other=randomUUID(),req=randomUUID();
 const action=(kind,detail,id=randomUUID())=>c.query("select irani_reconciliation_action($1,$2,'test',$3::jsonb) as result",[id,kind,JSON.stringify(detail)]);
 try{await c.query("BEGIN");const dates=(await c.query("select to_char((now() at time zone 'Asia/Kolkata')::date,'YYYY-MM-DD') as today,to_char((now() at time zone 'Asia/Kolkata')::date-1,'YYYY-MM-DD') as yesterday")).rows[0];
 await c.query("insert into transactions(id,type,category,amount,payment_mode) values($1,'sale','test',120,'online'),($2,'sale','test',120,'cash')",[s,other]);
 const importData={account,rows:[{date:dates.today,reference:"UTR-TEST",amountPaise:12000}]};
 assert.equal((await action("import",importData,req)).rows[0].result.added,1);assert.equal((await action("import",importData,req)).rows[0].result.added,1);assert.equal((await action("import",importData)).rows[0].result.duplicates,1);
 await c.query("SAVEPOINT conflicting");await assert.rejects(action("import",{account,rows:[{...importData.rows[0],reference:"AAA"},{...importData.rows[0],amountPaise:100}]}),/different date or amount/);await c.query("ROLLBACK TO SAVEPOINT conflicting");assert.equal((await c.query("select count(*)::int as n from reconciliation_credits where account_alias=$1",[account])).rows[0].n,1);
 const creditId=(await c.query("select id from reconciliation_credits where account_alias=$1",[account])).rows[0].id;
 await c.query("SAVEPOINT cash");await assert.rejects(action("match",{creditId,saleId:other,confirmed:true}),/equal positive online/);await c.query("ROLLBACK TO SAVEPOINT cash");
 const match=randomUUID();await action("match",{creditId,saleId:s,confirmed:true},match);await action("match",{creditId,saleId:s,confirmed:true},match);
 const month=dates.today.slice(0,7),first=month+"-01",next=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10);const q=new PgDialect().sqlToQuery(reconciliationQuery(first,next,first,next));const report=(await c.query(q.sql,q.params)).rows[0];assert.equal(report.credits.find(x=>x.id===creditId).saleId,s);
 await c.query("SAVEPOINT guard");await assert.rejects(c.query("update transactions set amount=121 where id=$1",[s]),/Unmatch this payment/);await c.query("ROLLBACK TO SAVEPOINT guard");
 await action("unmatch",{creditId,reason:"Wrong receipt"});await action("exclude",{creditId,reason:"Internal transfer"});await action("restore",{creditId,reason:"Review again"});
 assert.equal((await c.query("select count(*)::int as n from reconciliation_links where credit_id=$1",[creditId])).rows[0].n,0);
 assert.equal((await c.query("select amount from transactions where id=$1",[s])).rows[0].amount,120);
 }finally{await c.query("ROLLBACK");c.release();await pool.end();}
});
