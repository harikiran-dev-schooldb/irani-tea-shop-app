import {NextResponse} from "next/server";
import {desc} from "drizzle-orm";
import {dailyReportDeliveries} from "@/db/schema";
import {whatsappConfigured} from "@/lib/whatsapp-daily-report";
import {paytmConfig} from "@/lib/paytm-provider";
import {getDb} from "@/db";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {businessDateKey,monthBounds} from "@/lib/monthly-report";
import {accountingDailyQuery} from "@/lib/accounting-query";
import {accountingKeys,addAmounts,accountingTotals,type Amounts} from "@/lib/accounting";
import {branchDirectory,type OwnerReport} from "@/lib/owner-suite";
import {ownerReportQuery} from "@/lib/owner-suite-query";
export const runtime="nodejs";export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request){
 const a=await authorizeShopRequest(request);if(a instanceof NextResponse)return a;if(a.role!=="owner")return NextResponse.json({error:"Owner access required."},{status:403,headers});
 const today=businessDateKey(new Date()),month=new URL(request.url).searchParams.get("month")??today.slice(0,7);
 try{
 const b=monthBounds(month);if(month>today.slice(0,7))return NextResponse.json({error:"Choose a current or past month."},{status:400,headers});
 const db=getDb(),[daily,report,delivery]=await Promise.all([db.execute(accountingDailyQuery(b.firstDay,b.nextDay)),db.execute(ownerReportQuery(b.firstDay,b.nextDay,today)),db.select({date:dailyReportDeliveries.businessDate,status:dailyReportDeliveries.status}).from(dailyReportDeliveries).orderBy(desc(dailyReportDeliveries.businessDate)).limit(1)]);
 const rows=daily.rows.map(r=>Object.fromEntries(accountingKeys.map(k=>[k,Number(r[k]??0)])) as Amounts);if(rows.some(r=>accountingKeys.some(k=>!Number.isSafeInteger(r[k]))))throw Error("Unsafe report precision");
 const totals=addAmounts(rows),t=accountingTotals(totals),r=report.rows[0];if(!r)throw Error("Missing owner report");
 const body:OwnerReport={month,today,financial:{netSales:t.netSales,expenses:t.expenses,salary:t.salary,cogs:totals.cogs,wastage:totals.wastage,result:t.estimatedResult},products:r.products as OwnerReport["products"],expenses:r.expenses as OwnerReport["expenses"],alerts:r.alerts as OwnerReport["alerts"],lastSummary:r.summary as OwnerReport["lastSummary"],branch:{name:process.env.SHOP_BRANCH_NAME?.trim().slice(0,80)||"Irani Tea",code:process.env.SHOP_BRANCH_CODE?.trim().slice(0,40)||"main",directory:branchDirectory(process.env.SHOP_BRANCH_DIRECTORY)},integrations:{whatsapp:whatsappConfigured(),paytm:!!paytmConfig(),lastDelivery:delivery[0]??null}};
 return NextResponse.json(body,{headers});
 }catch(e){console.error("Owner suite unavailable",e instanceof Error?e.name:"Database error");return NextResponse.json({error:"Owner report unavailable."},{status:503,headers});}
}
