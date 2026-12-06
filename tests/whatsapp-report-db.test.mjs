import {test} from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
test("manual and cron claims cannot both send the same business date",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});const c=await pool.connect();
 try{await c.query("BEGIN");const date="1997-12-06";const claim=()=>c.query("insert into daily_report_deliveries(business_date) values($1) on conflict do nothing returning business_date",[date]);
 assert.equal((await claim()).rowCount,1);assert.equal((await claim()).rowCount,0);
 for(const status of ["accepted","failed","unknown"]){await c.query("update daily_report_deliveries set status=$2 where business_date=$1",[date,status]);assert.equal((await claim()).rowCount,0);}
 }finally{await c.query("ROLLBACK");c.release();await pool.end();}
});
