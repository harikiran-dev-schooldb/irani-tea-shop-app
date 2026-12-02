import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID,randomBytes} from "node:crypto";
import pg from "pg";
import {PgDialect} from "drizzle-orm/pg-core";
import {memberBalance,claimQuery,lockMember,redeemQuery} from "../lib/loyalty-query.ts";
import {sql} from "drizzle-orm";
test("single receipt claim, reward stock consumption and retry",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
 const c=await pool.connect(),dialect=new PgDialect(),member=randomUUID(),member2=randomUUID(),order=randomUUID(),sale=randomUUID(),menu=randomUUID(),ingredient=randomUUID(),reward=randomUUID();
 const execute=async q=>{const x=dialect.sqlToQuery(q);return c.query(x.sql,x.params);};
 try{
 await c.query("BEGIN");
 await c.query("INSERT INTO loyalty_members(id,code) VALUES($1,$2),($3,$4)",[member,randomBytes(6).toString("hex").toUpperCase(),member2,randomBytes(6).toString("hex").toUpperCase()]);
 const receipt=(await c.query("INSERT INTO orders(id,customer,item_count,total) VALUES($1,'Test',1,100) RETURNING order_no",[order])).rows[0].order_no;
 await c.query("INSERT INTO transactions(id,type,category,amount,order_id) VALUES($1,'sale','test',100,$2)",[sale,order]);
 await c.query("INSERT INTO checkout_requests(id,actor_id,fingerprint,order_id,receipt) VALUES($1,'test','hash',$2,'{\"total\":100,\"paymentMode\":\"cash\"}')",[randomUUID(),order]);
 assert.equal((await execute(claimQuery(member,receipt,"test"))).rowCount,1);
 assert.equal((await execute(claimQuery(member2,receipt,"test"))).rowCount,0);
 const balance=async()=>Number((await execute(sql`select ${memberBalance(member)} as points`)).rows[0].points);
 assert.equal(await balance(),10);
 await c.query("INSERT INTO menu_items(id,name,category,price,stock_qty) VALUES($1,'Irani Tea','Tea',15,5)",[menu]);
 await c.query("INSERT INTO ingredients(id,name,unit,stock_qty,unit_cost_paise) VALUES($1,$2,'ml',1000,6)",[ingredient,"Milk "+ingredient]);
 await c.query("INSERT INTO recipe_ingredients(menu_item_id,ingredient_id,quantity) VALUES($1,$2,100)",[menu,ingredient]);
 await execute(lockMember(member));
 assert.equal((await execute(redeemQuery({memberId:member,id:reward,actorId:"test"}))).rowCount,1);
 assert.equal((await execute(redeemQuery({memberId:member,id:reward,actorId:"test"}))).rowCount,0);
 assert.equal(await balance(),0);
 assert.equal((await c.query("SELECT stock_qty FROM menu_items WHERE id=$1",[menu])).rows[0].stock_qty,4);
 assert.equal((await c.query("SELECT stock_qty FROM ingredients WHERE id=$1",[ingredient])).rows[0].stock_qty,900);
 await c.query("INSERT INTO order_refunds(id,order_id,original_transaction_id,amount,payment_mode,reason,actor_id) VALUES($1,$2,$3,100,'cash','test','test')",[randomUUID(),order,sale]);
 assert.equal(await balance(),-10);
 }finally{await c.query("ROLLBACK");c.release();await pool.end();}
});
