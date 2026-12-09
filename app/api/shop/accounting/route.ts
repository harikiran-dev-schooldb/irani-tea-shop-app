import {and,eq,gte,lt} from "drizzle-orm";
import {NextResponse,after} from "next/server";
import {sendBusinessPush} from "@/lib/pwa-push-server";
import {getDb} from "@/db";
import {accountingClosings} from "@/db/schema";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {businessDateKey,monthBounds,monthKey} from "@/lib/monthly-report";
import {validDate} from "@/lib/finance";
import {accountingKeys,parseClosingPaise,type AccountingDay} from "@/lib/accounting";
import {accountingDailyQuery,closeAccountingQuery} from "@/lib/accounting-query";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
async function owner(request:Request){const auth=await authorizeShopRequest(request);if(auth instanceof NextResponse)return auth;return auth.role==="owner"?auth:fail("Owner access required.",403);}
export async function GET(request:Request){
 const auth=await owner(request);if(auth instanceof NextResponse)return auth;
 const month=new URL(request.url).searchParams.get("month")??monthKey(new Date());
 let bounds:ReturnType<typeof monthBounds>;
 try{bounds=monthBounds(month);}catch{return fail("Choose a valid month.");}
 try{
  const db=getDb();
  const [rows,closings]=await Promise.all([db.execute(accountingDailyQuery(bounds.firstDay,bounds.nextDay)),db.select().from(accountingClosings).where(and(gte(accountingClosings.businessDate,bounds.firstDay),lt(accountingClosings.businessDate,bounds.nextDay)))]);
  const days=rows.rows.map(row=>({date:String(row.date),...Object.fromEntries(accountingKeys.map(k=>[k,Number(row[k]??0)]))}) as AccountingDay);
  if(days.some(row=>accountingKeys.some(k=>!Number.isSafeInteger(row[k]))))return fail("Report amounts exceed supported precision.",503);
  return NextResponse.json({month,days,closings},{headers});
 }catch(error){console.error("Accounting read failed",error);return fail("Accounting unavailable. Apply migration 0009 and retry.",503);}
}
export async function POST(request:Request){
 const auth=await owner(request);if(auth instanceof NextResponse)return auth;
 let date:string,openingPaise:number,actualPaise:number,previewMovementPaise:number;
 try{
 const raw:unknown=await request.json();if(!raw||typeof raw!=="object"||Array.isArray(raw))return fail("Invalid closing.");const p=raw as Record<string,unknown>;date=validDate(p.date);if(date>businessDateKey(new Date())||date<"2000-01-01")return fail("Choose a past or current business date.");
 openingPaise=parseClosingPaise(p.opening);actualPaise=parseClosingPaise(p.actual);
 if(p.reviewed!==true||!Number.isSafeInteger(p.previewMovementPaise))return fail("Review cash movements and confirm the drawer count.");
 previewMovementPaise=Number(p.previewMovementPaise);
 }catch(e){return fail(e instanceof Error?e.message:"Invalid closing.");}
 try{
 const db=getDb(),next=new Date(Date.parse(date+"T00:00:00Z")+86400000).toISOString().slice(0,10);
 const result=await db.execute(closeAccountingQuery({date,next,openingPaise,actualPaise,previewMovementPaise,actorId:auth.userId}));
 if(!result.rows.length)return fail("Cash movements changed. Refresh and review the new expected balance before closing.",409);
 const [closing]=await db.select().from(accountingClosings).where(eq(accountingClosings.businessDate,date));
 if(closing)after(()=>sendBusinessPush("closing",date));
 return NextResponse.json({closing},{headers});
 }catch(e){console.error("Accounting close failed",e);return fail("Closing not confirmed. Refresh and check the recorded closing before retrying.",503);}
}
