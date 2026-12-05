import {test} from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import {randomUUID} from "node:crypto";
test("Paytm guard blocks unverified and staging checkouts; verified production receipt consumes once",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL}),c=await pool.connect(),id=randomUUID(),order=randomUUID();
 try{await c.query("BEGIN");await c.query("insert into orders(id,item_count,total) values($1,1,60)",[order]);
 await c.query("insert into paytm_checkout_intents(id,actor_id,merchant_id,mode,provider_order_id,fingerprint,intent,amount_rupees) values($1,'actor','M','staging',$2,'fp','{}',60)",[id,"TEST"+id]);
 const add=()=>c.query("insert into checkout_requests(id,actor_id,fingerprint,order_id,receipt) values($1,'actor','fp',$2,'{\"paymentMode\":\"online\",\"total\":60}')",[id,order]);
 await c.query("SAVEPOINT guard");await assert.rejects(add(),/Paytm payment is not verified/);await c.query("ROLLBACK TO SAVEPOINT guard");
 await c.query("update paytm_checkout_intents set state='verified',txn_id='TEST',checked_at=now() where id=$1",[id]);await c.query("SAVEPOINT staging");await assert.rejects(add(),/Paytm payment is not verified/);await c.query("ROLLBACK TO SAVEPOINT staging");
 await c.query("update paytm_checkout_intents set mode='production' where id=$1",[id]);await add();assert.equal((await c.query("select state from paytm_checkout_intents where id=$1",[id])).rows[0].state,"completed");
 }finally{await c.query("ROLLBACK");c.release();await pool.end();}
});
