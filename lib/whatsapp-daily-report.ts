import {eq} from "drizzle-orm";
import {getDb} from "@/db";
import {dailyBusinessSummaries,dailyReportDeliveries} from "@/db/schema";
export function whatsappConfigured(){
 return process.env.SHOP_WHATSAPP_REPORTS_ENABLED==="true"&&process.env.SHOP_WHATSAPP_OWNER_CONSENT==="true"&&/^v\d+\.\d+$/.test(process.env.WHATSAPP_GRAPH_VERSION??"")&&/^\d{5,30}$/.test(process.env.WHATSAPP_PHONE_NUMBER_ID??"")&&/^\d{8,15}$/.test(process.env.WHATSAPP_OWNER_RECIPIENT??"")&&/^[a-z0-9_]{1,100}$/.test(process.env.WHATSAPP_DAILY_TEMPLATE??"")&&/^[a-z]{2,3}(_[A-Z]{2})?$/.test(process.env.WHATSAPP_TEMPLATE_LANGUAGE??"")&&!!process.env.WHATSAPP_ACCESS_TOKEN;
}
export async function sendArchivedDailyReport(date:string){
 if(!whatsappConfigured())return "disabled";
 const db=getDb(),[archive]=await db.select().from(dailyBusinessSummaries).where(eq(dailyBusinessSummaries.businessDate,date));
 if(!archive)return "archive-missing";
 const [claimed]=await db.insert(dailyReportDeliveries).values({businessDate:date}).onConflictDoNothing().returning({date:dailyReportDeliveries.businessDate});
 if(!claimed)return "already-attempted";
 const r=archive.summary,rupees=(amount:number)=>amount.toFixed(2);
 const params=[date,rupees(r.grossSales),rupees(r.refunds),rupees(r.netSales),rupees(r.expenses)].map(text=>({type:"text",text}));
 let status="unknown",providerMessageId:string|null=null;
 try{
 const response=await fetch("https://graph.facebook.com/"+process.env.WHATSAPP_GRAPH_VERSION+"/"+process.env.WHATSAPP_PHONE_NUMBER_ID+"/messages",{method:"POST",headers:{Authorization:"Bearer "+process.env.WHATSAPP_ACCESS_TOKEN,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",to:process.env.WHATSAPP_OWNER_RECIPIENT,type:"template",template:{name:process.env.WHATSAPP_DAILY_TEMPLATE,language:{code:process.env.WHATSAPP_TEMPLATE_LANGUAGE},components:[{type:"body",parameters:params}]}}),signal:AbortSignal.timeout(10000),cache:"no-store",redirect:"error"});
 const body=await response.json() as {messages?:{id?:string}[]};
 if(response.ok&&typeof body.messages?.[0]?.id==="string"){status="accepted";providerMessageId=body.messages[0].id.slice(0,250);}else if(response.status>=400&&response.status<500&&response.status!==408&&response.status!==429){status="failed";}
 }catch{status="unknown";}
 // A timeout can mean the provider accepted the message. Never retry automatically.
 await db.update(dailyReportDeliveries).set({status,providerMessageId,updatedAt:new Date()}).where(eq(dailyReportDeliveries.businessDate,date));
 return status;
}
