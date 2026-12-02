import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import pg from "pg";
import {PgDialect} from "drizzle-orm/pg-core";
import {refundQuery} from "../lib/refund-query.ts";
test("refund statement is atomic, full, single-use and safe for packaged stock",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:4});
 const menu=randomUUID(),order=randomUUID(),sale=randomUUID(),checkout=randomUUID();
 const dialect=new PgDialect();
 const base={orderId:order,amount:20,paymentMode:"cash",reason:"Returned unopened",reference:"",restock:true,actorId:"refund-test"};
 async function refund(values={}){const q=dialect.sqlToQuery(refundQuery({...base,id:randomUUID(),...values}));return pool.query(q.sql,q.params);}
 try{
 await pool.query("INSERT INTO menu_items(id,name,category,price,stock_qty) VALUES($1,'Test water','Water',10,8)",[menu]);
 await pool.query("INSERT INTO orders(id,customer,item_count,total) VALUES($1,'Test',2,20)",[order]);
 await pool.query("INSERT INTO order_items(order_id,menu_item_id,name,quantity,unit_price) VALUES($1,$2,'Test water',2,10)",[order,menu]);
 await pool.query("INSERT INTO transactions(id,type,category,amount,payment_mode,order_id) VALUES($1,'sale','Orders',20,'cash',$2)",[sale,order]);
 await pool.query("INSERT INTO checkout_requests(id,actor_id,fingerprint,order_id,receipt) VALUES($1,'test','hash',$2,$3::jsonb)",[checkout,order,JSON.stringify({total:20,paymentMode:"cash"})]);
 assert.equal((await refund({amount:10})).rowCount,0);
 assert.equal((await refund({paymentMode:"online"})).rowCount,0);
 await pool.query("UPDATE menu_items SET category='Tea' WHERE id=$1",[menu]);
 assert.equal((await refund()).rowCount,0);
 await pool.query("UPDATE menu_items SET category='Water' WHERE id=$1",[menu]);
 const result=await Promise.all([refund(),refund()]);
 assert.equal(result.reduce((n,r)=>n+r.rowCount,0),1);
 assert.equal((await pool.query("SELECT stock_qty FROM menu_items WHERE id=$1",[menu])).rows[0].stock_qty,10);
 assert.deepEqual((await pool.query("SELECT count(*)::int AS n,sum(amount)::int AS total FROM transactions WHERE order_id=$1",[order])).rows[0],{n:2,total:0});
 assert.equal((await pool.query("SELECT amount FROM transactions WHERE id=$1",[sale])).rows[0].amount,20);
 assert.equal((await pool.query("SELECT count(*)::int AS n FROM staff_audit WHERE target_id=$1",[order])).rows[0].n,1);
 }finally{await pool.query("DELETE FROM staff_audit WHERE target_id=$1",[order]);await pool.query("DELETE FROM order_refunds WHERE order_id=$1",[order]);await pool.query("DELETE FROM transactions WHERE order_id=$1",[order]);await pool.query("DELETE FROM checkout_requests WHERE id=$1",[checkout]);await pool.query("DELETE FROM orders WHERE id=$1",[order]);await pool.query("DELETE FROM menu_items WHERE id=$1",[menu]);await pool.end();}
});
