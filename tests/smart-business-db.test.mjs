import {test} from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import {PgDialect} from "drizzle-orm/pg-core";
import {dailySummaryQuery,demandQuery} from "../lib/smart-business-query.ts";
test("IST daily summary includes signed refunds, excludes next day, archive is unique",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL}),c=await pool.connect(),dialect=new PgDialect();
 const exec=async q=>{const x=dialect.sqlToQuery(q);return c.query(x.sql,x.params);};
 try{
 await c.query("BEGIN");
 await c.query("INSERT INTO transactions(type,category,amount,payment_mode,created_at) VALUES('sale','test',100,'cash','2099-01-01T18:30:00Z'),('sale','test',-20,'cash','2099-01-02T01:00:00Z'),('sale','test',50,'online','2099-01-02T02:00:00Z'),('expense','test',10,'cash','2099-01-02T02:00:00Z'),('sale','test',999,'cash','2099-01-02T18:30:00Z')");
 const result=(await exec(dailySummaryQuery("2099-01-02","2099-01-03"))).rows[0];
 assert.equal(Number(result.grossSales),150);assert.equal(Number(result.refunds),20);assert.equal(Number(result.netSales),130);assert.equal(Number(result.cashSales),80);assert.equal(Number(result.onlineSales),50);assert.equal(Number(result.expenses),10);assert.equal(result.saleCount,2);
 const demand=(await exec(demandQuery("2099-01-02","2099-01-03"))).rows[0];
 assert.equal(demand.days.length,1);assert.equal(Number(demand.days[0].value),150);
 await c.query("INSERT INTO daily_business_summaries(business_date,summary) VALUES('2099-01-02',$1::jsonb)",[JSON.stringify(result)]);
 assert.equal((await c.query("INSERT INTO daily_business_summaries(business_date,summary) VALUES('2099-01-02','{}') ON CONFLICT DO NOTHING")).rowCount,0);
 }finally{await c.query("ROLLBACK");c.release();await pool.end();}
});
