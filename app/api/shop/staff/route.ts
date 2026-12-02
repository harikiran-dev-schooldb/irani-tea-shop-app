import {and,desc,eq,gte,isNull,lt,or,sql} from "drizzle-orm";
import {NextResponse} from "next/server";
import {getDb} from "@/db";
import {staffProfiles,staffAttendance,staffPayroll,staffAudit} from "@/db/schema";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {businessDateKey,monthBounds,monthKey} from "@/lib/monthly-report";
import {parsePaise,validDate} from "@/lib/finance";
import {validShift} from "@/lib/staff";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
const text=(v:unknown,max=240)=>typeof v==="string"?v.trim().slice(0,max):"";
const uuid=(v:unknown)=>{if(typeof v!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw new Error("Invalid record identifier.");return v;};
async function owner(request:Request){const auth=await authorizeShopRequest(request);if(auth instanceof NextResponse)return auth;if(auth.role!=="owner")return fail("Owner access required.",403);return auth;}
export async function GET(request:Request){
 const auth=await owner(request);if(auth instanceof NextResponse)return auth;
 const month=new URL(request.url).searchParams.get("month")??monthKey(new Date());
 let bounds:ReturnType<typeof monthBounds>;try{bounds=monthBounds(month);}catch{return fail("Choose a valid month.");}
 try{
 const db=getDb();
 const [profiles,attendance,payroll,audit]=await Promise.all([
 db.select().from(staffProfiles).orderBy(staffProfiles.name),
 db.select().from(staffAttendance).where(or(and(gte(staffAttendance.businessDate,bounds.firstDay),lt(staffAttendance.businessDate,bounds.nextDay)),isNull(staffAttendance.checkOut))).orderBy(desc(staffAttendance.checkIn)),
 db.select().from(staffPayroll).where(eq(staffPayroll.payMonth,month)).orderBy(desc(staffPayroll.businessDate),desc(staffPayroll.createdAt)),
 db.select().from(staffAudit).orderBy(desc(staffAudit.createdAt)).limit(200),
 ]);
 return NextResponse.json({profiles,attendance,payroll,audit,staffAccessEnabled:process.env.SHOP_STAFF_ACCESS_ENABLED==="true"},{headers});
 }catch(error){console.error("Staff read failed",error);return fail("Staff management unavailable. Apply migration 0006 first.",503);}
}
export async function POST(request:Request){
 const auth=await owner(request);if(auth instanceof NextResponse)return auth;
 let p:Record<string,unknown>;try{const body:unknown=await request.json();if(!body||typeof body!=="object"||Array.isArray(body))return fail("Invalid request.");p=body as Record<string,unknown>;}catch{return fail("Invalid request.");}
 try{
 const db=getDb(),kind=p.kind,id=uuid(p.id);
 const audit=(action:string,targetId:string)=>db.insert(staffAudit).values({actorId:auth.userId,action,targetId});
 if(kind==="profile-create"){
  const name=text(p.name,100),role=p.role;
  if(!name||!(role==="employee"||role==="cashier"))return fail("Choose a name and valid staff role.");
  const clerkUserId=text(p.clerkUserId,150)||null;
  if(clerkUserId&&(!/^user_[A-Za-z0-9]+$/.test(clerkUserId)||clerkUserId===auth.userId))return fail("Enter a different valid Clerk user ID.");
  if(role==="cashier"&&!clerkUserId)return fail("Link an existing Clerk user ID for cashier access.");
  const shift=validShift(p.shiftStart,p.shiftEnd);
  const monthlySalaryPaise=p.salary==="0"?0:parsePaise(p.salary);
  const [prior]=await db.select().from(staffProfiles).where(eq(staffProfiles.id,id));
  if(prior){if(prior.name!==name||prior.role!==role||prior.clerkUserId!==clerkUserId||prior.monthlySalaryPaise!==monthlySalaryPaise||prior.shiftStart!==shift.shiftStart||prior.shiftEnd!==shift.shiftEnd)return fail("Request ID already used.",409);}
  else await db.batch([db.insert(staffProfiles).values({id,name,role,clerkUserId,monthlySalaryPaise,...shift}),audit("staff-create",id)]);
 }else if(kind==="profile-status"){
  const staffId=uuid(p.staffId);if(typeof p.active!=="boolean")return fail("Choose active or inactive.");
  // Audit only actual changes; duplicate toggles do not create extra events.
  await db.execute(sql`with changed as (update staff_profiles set active=${p.active} where id=${staffId}::uuid and active<>${p.active} returning id) insert into staff_audit(actor_id,action,target_id) select ${auth.userId},${p.active?"staff-activate":"staff-deactivate"},id::text from changed`);
 }else if(kind==="clock-in"){
  const staffId=uuid(p.staffId),now=new Date();
  const [prior]=await db.select().from(staffAttendance).where(eq(staffAttendance.id,id));
  if(prior){if(prior.staffId!==staffId||prior.recordedBy!==auth.userId)return fail("Request ID already used.",409);}
  else {
   const [profile]=await db.select({active:staffProfiles.active}).from(staffProfiles).where(eq(staffProfiles.id,staffId));
   if(!profile?.active)return fail("Select active staff.");
   await db.batch([db.insert(staffAttendance).values({id,staffId,businessDate:businessDateKey(now),checkIn:now,recordedBy:auth.userId}),audit("clock-in",id)]);
  }
 }else if(kind==="clock-out"){
  const attendanceId=uuid(p.attendanceId),now=new Date();
  await db.execute(sql`with changed as (update staff_attendance set check_out=${now.toISOString()}::timestamptz where id=${attendanceId}::uuid and check_out is null and check_in<${now.toISOString()}::timestamptz returning id) insert into staff_audit(actor_id,action,target_id) select ${auth.userId},'clock-out',id::text from changed`);
  const [row]=await db.select().from(staffAttendance).where(eq(staffAttendance.id,attendanceId));
  if(!row?.checkOut)return fail("Check-out could not be recorded.",409);
 }else if(kind==="payroll"){
  const staffId=uuid(p.staffId),entryKind=p.entryKind,paymentMode=p.paymentMode;
  if(!(entryKind==="salary"||entryKind==="advance")||!(paymentMode==="cash"||paymentMode==="online"))return fail("Choose payroll type and payment mode.");
  const amountPaise=parsePaise(p.amount),businessDate=validDate(p.businessDate),payMonth=text(p.payMonth,7),note=text(p.note);
  if(businessDate>businessDateKey(new Date())||payMonth>monthKey(new Date()))return fail("Payment dates cannot be in the future.");
  monthBounds(payMonth);
  const [prior]=await db.select().from(staffPayroll).where(eq(staffPayroll.id,id));
  if(prior){if(prior.staffId!==staffId||prior.kind!==entryKind||prior.amountPaise!==amountPaise||prior.businessDate!==businessDate||prior.payMonth!==payMonth||prior.paymentMode!==paymentMode||prior.note!==note||prior.recordedBy!==auth.userId)return fail("Request ID already used.",409);}
  else await db.batch([db.insert(staffPayroll).values({id,staffId,kind:entryKind,amountPaise,businessDate,payMonth,paymentMode,note,recordedBy:auth.userId}),audit("payroll-"+entryKind,id)]);
 }else return fail("Unknown staff operation.");
 return NextResponse.json({ok:true},{headers});
 }catch(error){
  if(error instanceof Error&&/^(Enter |Choose |Invalid record)/.test(error.message))return fail(error.message);
  // Neon can wrap PostgreSQL errors; preserve uncertain-save semantics for retries.
  const code=error&&typeof error==="object"&&"code" in error?error.code:undefined;
  if(code==="23505")return fail("Duplicate linked account, open attendance session, or record. Refresh and check existing records.",409);
  console.error("Staff write failed",error);return fail("Could not confirm the entry. Check existing records before retrying.",503);
 }
}
