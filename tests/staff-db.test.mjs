import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import pg from "pg";
test("staff constraints reject two concurrent open shifts and invalid payroll",async()=>{
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:4});
 const id=randomUUID(),link="user_"+id.replaceAll("-","");
 try{
 await pool.query("INSERT INTO staff_profiles(id,name,clerk_user_id,role) VALUES($1,'Test staff',$2,'cashier')",[id,link]);
 const clock=()=>pool.query("INSERT INTO staff_attendance(id,staff_id,business_date,check_in,recorded_by) VALUES($1,$2,'2026-12-02',now(),'test')",[randomUUID(),id]);
 const outcomes=await Promise.allSettled([clock(),clock()]);
 assert.equal(outcomes.filter(x=>x.status==="fulfilled").length,1);
 assert.equal(outcomes.find(x=>x.status==="rejected").reason.code,"23505");
 await assert.rejects(pool.query("INSERT INTO staff_profiles(id,name,clerk_user_id) VALUES($1,'Duplicate',$2)",[randomUUID(),link]),e=>e.code==="23505");
 await assert.rejects(pool.query("INSERT INTO staff_payroll(id,staff_id,kind,amount_paise,pay_month,business_date,payment_mode,recorded_by) VALUES($1,$2,'salary',0,'2026-12','2026-12-02','cash','test')",[randomUUID(),id]),e=>e.code==="23514");
 }finally{await pool.query("DELETE FROM staff_payroll WHERE staff_id=$1",[id]);await pool.query("DELETE FROM staff_attendance WHERE staff_id=$1",[id]);await pool.query("DELETE FROM staff_profiles WHERE id=$1",[id]);await pool.end();}
});
