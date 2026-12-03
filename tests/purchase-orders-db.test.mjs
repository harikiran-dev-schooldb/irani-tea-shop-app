import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import pg from "pg";
test("purchase order approval, partial receipts, tracked batch, explicit payable, no duplicate stock",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL}),c=await pool.connect(),a=randomUUID(),b=randomUUID(),po=randomUUID(),l1=randomUUID(),l2=randomUUID(),r1=randomUUID(),r2=randomUUID(),r3=randomUUID();
 const action=(request,kind,detail)=>c.query("select irani_purchase_order_action($1,$2,$3,'test',$4::jsonb)",[request,po,kind,JSON.stringify(detail)]);
 const status=async()=>(await c.query("select status from purchase_orders where id=$1",[po])).rows[0].status;
 const stock=async id=>(await c.query("select stock_qty from ingredients where id=$1",[id])).rows[0].stock_qty;
 try{await c.query("BEGIN");
 await c.query("insert into ingredients(id,name,unit) values($1,$2,'ml'),($3,$4,'g')",[a,"PO milk "+a,b,"PO tea "+b]);
 await c.query("select irani_batch_action($1,$2,'enable','test',$3::jsonb)",[randomUUID(),a,JSON.stringify({label:"opening",expiry:null,confirmed:true})]);
 const draft={supplier:"Test Supplier",expectedOn:null,note:"",lines:[{id:l1,ingredientId:a,quantity:20,estimatedCostPaise:400},{id:l2,ingredientId:b,quantity:10,estimatedCostPaise:200}]};
 await action(po,"create",draft);await action(po,"create",draft);assert.equal(await status(),"draft");assert.equal(await stock(a),0);
 const receipt={lineId:l1,quantity:10,actualCostPaise:200,label:"Lot A",expiry:null,registerPayable:true,dueDate:null,reference:"Invoice",confirmed:true};
 await c.query("SAVEPOINT before_issue");await assert.rejects(action(r1,"receive",receipt),/Issue the order/);await c.query("ROLLBACK TO SAVEPOINT before_issue");
 await action(randomUUID(),"issue",{confirmed:true});assert.equal(await status(),"issued");assert.equal(await stock(a),0);
 await action(r1,"receive",receipt);await action(r1,"receive",receipt);assert.equal(await stock(a),10);assert.equal(await status(),"partial");
 assert.equal((await c.query("select remaining_qty from ingredient_batches where id=$1",[r1])).rows[0].remaining_qty,10);
 assert.equal((await c.query("select amount_paise from supplier_invoices where purchase_id=$1",[r1])).rows[0].amount_paise,200);
 await c.query("SAVEPOINT excessive");await assert.rejects(action(randomUUID(),"receive",{...receipt,quantity:11}),/Invalid receipt/);await c.query("ROLLBACK TO SAVEPOINT excessive");
 await action(r2,"receive",{...receipt,registerPayable:false,reference:""});assert.equal(await stock(a),20);
 await action(r3,"receive",{...receipt,lineId:l2,registerPayable:false,reference:""});assert.equal(await status(),"received");assert.equal(await stock(b),10);
 assert.equal((await c.query("select count(*)::int as n from ingredient_purchases where id=any($1::uuid[])",[[r1,r2,r3]])).rows[0].n,3);
 assert.equal((await c.query("select count(*)::int as n from supplier_invoices where purchase_id=any($1::uuid[])",[[r1,r2,r3]])).rows[0].n,1);
 }finally{await c.query("ROLLBACK");c.release();await pool.end();}
});
