import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import pg from "pg";
import {PgDialect} from "drizzle-orm/pg-core";
import {accountingDailyQuery,closeAccountingQuery} from "../lib/accounting-query.ts";
test("exact accounting SQL calculates drawer and rejects stale close",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
 const c=await pool.connect();const dialect=new PgDialect();
 const date="2098-01-03",next="2098-01-04",staff=randomUUID();
 const execute=async q=>{const compiled=dialect.sqlToQuery(q);return c.query(compiled.sql,compiled.params);};
 try{
 await c.query("BEGIN");
 await c.query("INSERT INTO transactions(type,category,amount,payment_mode,created_at) VALUES('sale','test',100,'cash','2098-01-02T18:30:00Z'),('sale','test',-20,'cash','2098-01-03T01:00:00Z'),('expense','test',10,'cash','2098-01-03T01:00:00Z'),('sale','test',25,'online','2098-01-03T01:00:00Z'),('sale','test',99,'cash','2098-01-03T18:30:00Z')");
 await c.query("INSERT INTO capital_movements(id,kind,amount_paise,payment_mode,business_date,recorded_by) VALUES($1,'investment',1234,'cash',$2,'test')",[randomUUID(),date]);
 await c.query("INSERT INTO staff_profiles(id,name) VALUES($1,'Accounting test')",[staff]);
 await c.query("INSERT INTO staff_payroll(id,staff_id,kind,amount_paise,pay_month,business_date,payment_mode,recorded_by) VALUES($1,$2,'salary',345,'2098-01',$3,'cash','test')",[randomUUID(),staff,date]);
 const data=(await execute(accountingDailyQuery(date,next))).rows[0];
 assert.equal(Number(data.cashSales),8000);assert.equal(Number(data.onlineSales),2500);assert.equal(Number(data.cashExpenses),1000);assert.equal(Number(data.cashInvestments),1234);assert.equal(Number(data.cashSalaries),345);
 const base={date,next,openingPaise:1000,actualPaise:9889,actorId:"test"};
 assert.equal((await execute(closeAccountingQuery({...base,previewMovementPaise:0}))).rowCount,0);
 assert.equal((await execute(closeAccountingQuery({...base,previewMovementPaise:7889}))).rowCount,1);
 const row=(await c.query("SELECT expected_paise,difference_paise FROM accounting_closings WHERE business_date=$1",[date])).rows[0];
 assert.equal(Number(row.expected_paise),8889);assert.equal(Number(row.difference_paise),1000);
 }finally{await c.query("ROLLBACK");c.release();await pool.end();}
});
