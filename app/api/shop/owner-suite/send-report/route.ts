import {NextResponse} from "next/server";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {businessDateKey} from "@/lib/monthly-report";
import {addDays} from "@/lib/smart-business";
import {archiveDailySummary} from "@/lib/smart-business-server";
import {sendArchivedDailyReport,whatsappConfigured} from "@/lib/whatsapp-daily-report";
import {getDb} from "@/db";
import {dailyReportDeliveries} from "@/db/schema";
import {eq} from "drizzle-orm";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
export async function POST(request:Request){
 const respond=(body:object,status=200)=>NextResponse.json(body,{status,headers});
 // Explicit session bearer prevents cookie-only cross-site requests.
 if(!request.headers.get("authorization")?.startsWith("Bearer "))return respond({error:"Sign in to the owner workspace first."},401);
 const a=await authorizeShopRequest(request);
 if(a instanceof NextResponse)return a;
 if(a.source!=="clerk"||a.role!=="owner")return respond({error:"Verified owner access required."},403);
 if(!whatsappConfigured())return respond({error:"WhatsApp reporting is not configured."},503);
 try{
 const payload:unknown=await request.json();
 if(!payload||typeof payload!=="object"||!("confirmed" in payload)||payload.confirmed!==true)return respond({error:"Confirm sending yesterday's report."},400);
 const date=addDays(businessDateKey(new Date()),-1);
 await archiveDailySummary(date);
 const delivery=await sendArchivedDailyReport(date);
 const [attempt]=await getDb().select({status:dailyReportDeliveries.status}).from(dailyReportDeliveries).where(eq(dailyReportDeliveries.businessDate,date));
 return respond({date,delivery,status:attempt?.status??null});
 }catch(e){console.error("Manual report attempt not confirmed",e instanceof Error?e.name:"Unknown error");return respond({error:"Report operation not confirmed. Review delivery status before taking further action."},503);}
}
