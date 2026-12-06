import {eq} from "drizzle-orm";
import {getDb} from "@/db";
import {dailyBusinessSummaries,dailyReportDeliveries} from "@/db/schema";
import {dailyWhatsAppConfig} from "@/lib/whatsapp-config";
export function whatsappConfigured(){return !!dailyWhatsAppConfig(process.env);}
export async function sendArchivedDailyReport(date:string){
 const config=dailyWhatsAppConfig(process.env);
 if(!config)return "disabled";
 const db=getDb(),[archive]=await db.select().from(dailyBusinessSummaries).where(eq(dailyBusinessSummaries.businessDate,date));
 if(!archive)return "archive-missing";
 const [claimed]=await db.insert(dailyReportDeliveries).values({businessDate:date}).onConflictDoNothing().returning({date:dailyReportDeliveries.businessDate});
 if(!claimed)return "already-attempted";
 const r=archive.summary,rupees=(amount:number)=>amount.toFixed(2);
 const params=[date,rupees(r.grossSales),rupees(r.refunds),rupees(r.netSales),rupees(r.expenses)].map(text=>({type:"text",text}));
 let status="unknown",providerMessageId:string|null=null;
 try{
 const response=await fetch("https://graph.facebook.com/"+config.version+"/"+config.phoneId+"/messages",{method:"POST",headers:{Authorization:"Bearer "+config.token,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",to:config.recipient,type:"template",template:{name:config.template,language:{code:config.language},components:[{type:"body",parameters:params}]}}),signal:AbortSignal.timeout(10000),cache:"no-store",redirect:"error"});
 const body=await response.json() as {messages?:{id?:string}[]};
 if(response.ok&&typeof body.messages?.[0]?.id==="string"){status="accepted";providerMessageId=body.messages[0].id.slice(0,250);}else if(response.status>=400&&response.status<500&&response.status!==408&&response.status!==429){status="failed";}
 }catch{status="unknown";}
 // A timeout can mean the provider accepted the message. Never retry automatically.
 await db.update(dailyReportDeliveries).set({status,providerMessageId,updatedAt:new Date()}).where(eq(dailyReportDeliveries.businessDate,date));
 return status;
}
