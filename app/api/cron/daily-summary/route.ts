import {sendBusinessPush,checkLowStockPush} from "@/lib/pwa-push-server";
import {timingSafeEqual} from "node:crypto";
import {NextResponse} from "next/server";
import {businessDateKey} from "@/lib/monthly-report";
import {addDays} from "@/lib/smart-business";
import {archiveDailySummary} from "@/lib/smart-business-server";
import {archiveBusinessAutomation} from "@/lib/business-automation";
import {sendArchivedDailyReport} from "@/lib/whatsapp-daily-report";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const secret=process.env.CRON_SECRET;
 const headers={"Cache-Control":"no-store"};
 if(!secret||secret.length<32)return NextResponse.json({error:"Daily summary scheduler not configured."},{status:503,headers});
 const a=Buffer.from(request.headers.get("authorization")??""),b=Buffer.from("Bearer "+secret);
 if(a.length!==b.length||!timingSafeEqual(a,b))return NextResponse.json({error:"Unauthorized"},{status:401,headers});
 try{const date=await archiveDailySummary(addDays(businessDateKey(new Date()),-1));const delivery=await sendArchivedDailyReport(date).catch(()=> "unknown");const automation=await archiveBusinessAutomation(businessDateKey(new Date())).then(()=>"recorded").catch(()=> "unavailable");const [push,stockPush]=await Promise.all([sendBusinessPush("daily",date),checkLowStockPush()]);return NextResponse.json({ok:true,date,delivery,automation,push,stockPush},{headers});}catch(e){console.error("Daily summary archive failed",e);return NextResponse.json({error:"Archive not confirmed"},{status:503,headers});}
}
