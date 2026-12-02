import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import pg from "pg";
test("duplicate checkout transaction rolls back order and stock mutation",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:4});
 const menu=randomUUID(),request=randomUUID(),order1=randomUUID(),order2=randomUUID();
 async function checkout(order){
  const c=await pool.connect();
  try{await c.query("BEGIN");await c.query("INSERT INTO orders(id,customer,item_count,total) VALUES($1,'Test',1,15)",[order]);await c.query("UPDATE menu_items SET stock_qty=stock_qty-1 WHERE id=$1",[menu]);await c.query("INSERT INTO checkout_requests(id,actor_id,fingerprint,order_id,receipt) VALUES($1,'test','hash',$2,'{}')",[request,order]);await c.query("COMMIT");return true;}catch(e){await c.query("ROLLBACK");if(e.code==="23505")return false;throw e;}finally{c.release();}
 }
 try{
 await pool.query("INSERT INTO menu_items(id,name,category,price,stock_qty) VALUES($1,'Test tea','Tea',15,10)",[menu]);
 const results=await Promise.all([checkout(order1),checkout(order2)]);
 assert.equal(results.filter(Boolean).length,1);
 assert.equal((await pool.query("SELECT stock_qty FROM menu_items WHERE id=$1",[menu])).rows[0].stock_qty,9);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM orders WHERE id=ANY($1::uuid[])",[[order1,order2]])).rows[0].n,1);
 }finally{await pool.query("DELETE FROM checkout_requests WHERE id=$1",[request]);await pool.query("DELETE FROM orders WHERE id=ANY($1::uuid[])",[[order1,order2]]);await pool.query("DELETE FROM menu_items WHERE id=$1",[menu]);await pool.end();}
});
