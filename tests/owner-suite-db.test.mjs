import {test} from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import {PgDialect} from "drizzle-orm/pg-core";
import {ownerReportQuery} from "../lib/owner-suite-query.ts";
test("owner query runs against the complete schema and distinguishes missing recipe cost",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});const c=await pool.connect();
 try{await c.query("BEGIN");const row=(await c.query("insert into menu_items(name,category,price) values('Owner test tea','Test',15) returning id")).rows[0];const q=new PgDialect().sqlToQuery(ownerReportQuery("2026-12-01","2027-01-01","2026-12-05"));const result=(await c.query(q.sql,q.params)).rows[0];const p=result.products.find(p=>p.id===row.id);assert.equal(p.pricePaise,1500);assert.equal(p.recipeCount,0);assert.ok(result.alerts.some(a=>a.label==="Products with missing recipe or cost"&&a.count>=1));
 }finally{await c.query("ROLLBACK");c.release();await pool.end();}
});
