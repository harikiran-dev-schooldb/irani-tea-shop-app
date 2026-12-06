import {desc,lt,eq} from "drizzle-orm";
import {NextResponse} from "next/server";
import {getDb} from "@/db";
import {dailyBusinessSummaries,dailyReportDeliveries} from "@/db/schema";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {businessDateKey} from "@/lib/monthly-report";
import {dailyWhatsAppConfig} from "@/lib/whatsapp-config";
import {sendArchivedDailyReport} from "@/lib/whatsapp-daily-report";
import {confirmReportRequest,maskRecipient,type WhatsAppReportControl} from "@/lib/whatsapp-report-control";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=30;
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
async function owner(request:Request){
 const a=await authorizeShopRequest(request);
 if(a instanceof NextResponse)return a;
 if(a.role!=="owner")return fail("Owner access required.",403);
 return a;
}
async function latestArchive(){
 const [row]=await getDb().select().from(dailyBusinessSummaries).where(lt(dailyBusinessSummaries.businessDate,businessDateKey(new Date()))).orderBy(desc(dailyBusinessSummaries.businessDate)).limit(1);
 return row;
}
const attemptDto=(row:typeof dailyReportDeliveries.$inferSelect)=>({date:row.businessDate,status:row.status,attemptedAt:row.attemptedAt.toISOString(),updatedAt:row.updatedAt.toISOString()});
async function read():Promise<WhatsAppReportControl>{
 const config=dailyWhatsAppConfig(process.env),db=getDb();
 const [archive,history]=await Promise.all([latestArchive(),db.select().from(dailyReportDeliveries).orderBy(desc(dailyReportDeliveries.businessDate)).limit(30)]);
 const [attempt]=archive?await db.select().from(dailyReportDeliveries).where(eq(dailyReportDeliveries.businessDate,archive.businessDate)).limit(1):[];
 return {configured:!!config&&process.env.VERCEL_ENV==="production",recipientMasked:config?maskRecipient(config.recipient):null,template:config?.template??null,language:config?.language??null,archive:archive?{date:archive.businessDate,grossSales:archive.summary.grossSales,refunds:archive.summary.refunds,netSales:archive.summary.netSales,expenses:archive.summary.expenses}:null,attempt:attempt?attemptDto(attempt):null,history:history.map(attemptDto)};
}
export async function GET(request:Request){
 const a=await owner(request);if(a instanceof NextResponse)return a;
 try{return NextResponse.json(await read(),{headers});}catch{ return fail("WhatsApp report status unavailable.",503);}
}
export async function POST(request:Request){
 // Explicit bearer authentication and JSON request; do not accept a cookie-only cross-site form submission.
 if(!request.headers.get("authorization")?.startsWith("Bearer ")||!request.headers.get("content-type")?.startsWith("application/json"))return fail("Sign in and submit from the owner workspace.",401);
 const a=await owner(request);if(a instanceof NextResponse)return a;
 if(a.source!=="clerk"||process.env.VERCEL_ENV!=="production"||!dailyWhatsAppConfig(process.env))return fail("Production WhatsApp reporting is not enabled for this session.",403);
 try{
 const raw=await request.text();if(raw.length>1024)return fail("Invalid request.",400);
 let value:unknown;try{value=JSON.parse(raw);}catch{return fail("Invalid JSON.",400);}
 const archive=await latestArchive();
 if(!archive||!confirmReportRequest(value,archive.businessDate))return fail("Review and confirm the latest completed archived report before sending.",409);
 // Same per-business-date claim as the scheduled job. Concurrent clicks or cron cannot send a second report.
 const outcome=await sendArchivedDailyReport(archive.businessDate);
 return NextResponse.json({outcome,report:await read()},{headers});
 }catch{ return fail("Send outcome not confirmed. Refresh delivery history before taking further action.",503);}
}
