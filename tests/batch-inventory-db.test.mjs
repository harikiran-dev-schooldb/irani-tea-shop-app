import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import pg from "pg";
test("tracked stock FEFO, expired guard, targeted disposal and idempotency",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL}),c=await pool.connect(),id=randomUUID(),opening=randomUUID(),fresh=randomUUID(),soon=randomUUID(),discard=randomUUID();
 const action=(request,kind,detail)=>c.query("select irani_batch_action($1,$2,$3,'test',$4::jsonb)",[request,id,kind,JSON.stringify(detail)]);
 const count=async()=>Number((await c.query("select stock_qty from ingredients where id=$1",[id])).rows[0].stock_qty);
 try{
 await c.query("BEGIN");const days=(await c.query("select to_char((now() at time zone 'Asia/Kolkata')::date-1,'YYYY-MM-DD') as past,to_char((now() at time zone 'Asia/Kolkata')::date+1,'YYYY-MM-DD') as soon,to_char((now() at time zone 'Asia/Kolkata')::date+5,'YYYY-MM-DD') as later")).rows[0];
 await c.query("insert into ingredients(id,name,unit,stock_qty,unit_cost_paise) values($1,$2,'ml',10,2)",[id,"Batch test "+id]);
 await action(opening,"enable",{label:"Old",expiry:days.past,confirmed:true});
 await action(fresh,"receive",{label:"Fresh",expiry:days.later,quantity:20,totalCostPaise:40,supplier:"Test"});
 await action(soon,"receive",{label:"Soon",expiry:days.soon,quantity:15,totalCostPaise:30,supplier:"Test"});
 await action(soon,"receive",{label:"Soon",expiry:days.soon,quantity:15,totalCostPaise:30,supplier:"Test"});assert.equal(await count(),45);
 await c.query("update ingredients set stock_qty=stock_qty-18 where id=$1",[id]);
 const rem=async b=>Number((await c.query("select remaining_qty from ingredient_batches where id=$1",[b])).rows[0].remaining_qty);
 assert.equal(await rem(soon),0);assert.equal(await rem(fresh),17);assert.equal(await rem(opening),10);
 await c.query("SAVEPOINT expired_guard");await assert.rejects(c.query("update ingredients set stock_qty=stock_qty-18 where id=$1",[id]),/Insufficient non-expired/);await c.query("ROLLBACK TO SAVEPOINT expired_guard");assert.equal(await count(),27);
 await action(discard,"dispose",{batchId:opening,quantity:10,note:"Expired"});await action(discard,"dispose",{batchId:opening,quantity:10,note:"Expired"});assert.equal(await count(),17);assert.equal(await rem(opening),0);
 await c.query("SAVEPOINT legacy");await assert.rejects(c.query("update ingredients set stock_qty=stock_qty+1 where id=$1",[id]),/Use batch inventory/);await c.query("ROLLBACK TO SAVEPOINT legacy");assert.equal(await count(),17);
 }finally{await c.query("ROLLBACK");c.release();await pool.end();}
});
