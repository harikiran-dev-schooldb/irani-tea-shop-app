import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import pg from "pg";
import {PgDialect} from "drizzle-orm/pg-core";
import {completeOnlineOrderQuery,assertOnlineOrderLink} from "../lib/online-completion.ts";
test("only one concurrent completion commits; cancelled request cannot become a sale",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:4});
 const request=randomUUID(),cancelled=randomUUID(),a=randomUUID(),b=randomUUID(),d=randomUUID(),dialect=new PgDialect();
 async function complete(id,order){
 const c=await pool.connect();
 const exec=async q=>{const x=dialect.sqlToQuery(q);return c.query(x.sql,x.params);};
 try{await c.query("BEGIN");await c.query("INSERT INTO orders(id,customer,item_count,total) VALUES($1,'Online',1,20)",[order]);await exec(completeOnlineOrderQuery(id,"ready",order));await exec(assertOnlineOrderLink(id,order));await c.query("INSERT INTO transactions(type,category,amount,order_id) VALUES('sale','Online orders',20,$1)",[order]);await c.query("COMMIT");return true;}catch(e){await c.query("ROLLBACK");if(e.code==="22012")return false;throw e;}finally{c.release();}
 }
 try{
 await pool.query("INSERT INTO online_orders(id,customer,phone,fulfillment,status,lines,subtotal,total) VALUES($1,'Test','9000000001','pickup','ready','[]',20,20),($2,'Test','9000000002','pickup','cancelled','[]',20,20)",[request,cancelled]);
 const result=await Promise.all([complete(request,a),complete(request,b)]);
 assert.equal(result.filter(Boolean).length,1);
 assert.equal(await complete(cancelled,d),false);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM transactions WHERE order_id=ANY($1::uuid[])",[[a,b,d]])).rows[0].n,1);
 assert.equal((await pool.query("SELECT status FROM online_orders WHERE id=$1",[request])).rows[0].status,"completed");
 }finally{await pool.query("DELETE FROM transactions WHERE order_id=ANY($1::uuid[])",[[a,b,d]]);await pool.query("DELETE FROM online_orders WHERE id=ANY($1::uuid[])",[[request,cancelled]]);await pool.query("DELETE FROM orders WHERE id=ANY($1::uuid[])",[[a,b,d]]);await pool.end();}
});
