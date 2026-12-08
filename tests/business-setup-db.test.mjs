
import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import pg from "pg";
test("setup creates opening stock once, protects existing items, and adds recipes without expenses",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});const c=await pool.connect();const id=randomUUID(),name="Setup "+id,menu=randomUUID(),recipe=randomUUID();
 const save=(key,kind,payload,hash="same")=>c.query("select apply_business_setup($1,'test',$2,$3,$4::jsonb)",[key,hash,kind,JSON.stringify(payload)]);
 try{await c.query("BEGIN");const before=(await c.query("select count(*)::int as n from transactions")).rows[0].n;const stock=[{name,unit:"ml",quantity:1000,unitCostPaise:6,reorderAt:100}];await save(id,"stock",stock);await save(id,"stock",stock);const item=(await c.query("select id,stock_qty from ingredients where name=$1",[name])).rows[0];assert.equal(item.stock_qty,1000);assert.equal((await c.query("select count(*)::int as n from ingredient_movements where ingredient_id=$1",[item.id])).rows[0].n,1);
 await c.query("savepoint duplicate");await assert.rejects(save(randomUUID(),"stock",stock));await c.query("rollback to savepoint duplicate");
 await c.query("insert into menu_items(id,name,category,price) values($1,$2,'test',15)",[menu,name]);
 await save(recipe,"recipe",{menuId:menu,lines:[{ingredientId:item.id,quantity:100}]});
 await c.query("savepoint conflict");await assert.rejects(save(randomUUID(),"recipe",{menuId:menu,lines:[{ingredientId:item.id,quantity:120}]}));await c.query("rollback to savepoint conflict");
 assert.equal((await c.query("select quantity from recipe_ingredients where menu_item_id=$1",[menu])).rows[0].quantity,100);
 await save(randomUUID(),"supplier",{name,note:"test"});
 assert.equal((await c.query("select count(*)::int as n from transactions")).rows[0].n,before);
 }finally{await c.query("ROLLBACK");c.release();await pool.end();}
});
