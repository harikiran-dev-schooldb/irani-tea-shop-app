import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { onlineShopSettings } from "@/db/schema";

export type OnlineWindow={start:string;end:string};
export type OnlineSettings={acceptingOrders:boolean;deliveryEnabled:boolean;prepMinutes:number;windows:OnlineWindow[]};
const defaultWindows:OnlineWindow[]=[{start:"04:30",end:"11:00"},{start:"15:00",end:"20:00"}];
const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function validWindows(value:unknown):value is OnlineWindow[]{
 return Array.isArray(value)&&value.length>0&&value.length<=4&&value.every(v=>v&&typeof v==="object"&&time.test(String((v as OnlineWindow).start))&&time.test(String((v as OnlineWindow).end))&&(v as OnlineWindow).start<(v as OnlineWindow).end);
}
export async function readOnlineSettings():Promise<OnlineSettings>{
 const db=getDb();
 const [row]=await db.select().from(onlineShopSettings).where(eq(onlineShopSettings.id,"primary"));
 if(row)return {acceptingOrders:row.acceptingOrders,deliveryEnabled:row.deliveryEnabled,prepMinutes:row.prepMinutes,windows:validWindows(row.windows)?row.windows:defaultWindows};
 const [created]=await db.insert(onlineShopSettings).values({id:"primary"}).onConflictDoNothing().returning();
 return created?{acceptingOrders:created.acceptingOrders,deliveryEnabled:created.deliveryEnabled,prepMinutes:created.prepMinutes,windows:validWindows(created.windows)?created.windows:defaultWindows}:{acceptingOrders:true,deliveryEnabled:false,prepMinutes:20,windows:defaultWindows};
}
function istParts(date:Date){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(date);
 const part=(type:string)=>parts.find(p=>p.type===type)?.value??"";
 return {date:`${part("year")}-${part("month")}-${part("day")}`,time:`${part("hour")}:${part("minute")}`};
}
function addIstDays(date:string,days:number){
 const d=new Date(`${date}T12:00:00+05:30`);d.setUTCDate(d.getUTCDate()+days);return istParts(d).date;
}
export function onlineAvailability(settings:OnlineSettings,now=new Date()){
 const current=istParts(now),openNow=settings.windows.some(w=>current.time>=w.start&&current.time<w.end);
 const slots:{value:string;label:string}[]=[];
 for(let day=0;day<3;day++){
  const date=addIstDays(current.date,day);
  for(const w of settings.windows){
   const [sh,sm]=w.start.split(":").map(Number),[eh,em]=w.end.split(":").map(Number);
   for(let mins=sh*60+sm;mins<eh*60+em;mins+=15){
    const hh=String(Math.floor(mins/60)).padStart(2,"0"),mm=String(mins%60).padStart(2,"0");
    const instant=new Date(`${date}T${hh}:${mm}:00+05:30`);
    if(instant.getTime()>=now.getTime()+15*60000&&instant.getTime()<=now.getTime()+72*3600000)slots.push({value:instant.toISOString(),label:`${day===0?"Today":day===1?"Tomorrow":date} · ${new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",hour:"numeric",minute:"2-digit"}).format(instant)}`});
   }
  }
 }
 return {openNow,slots:slots.slice(0,80)};
}
export function acceptedSlot(settings:OnlineSettings,value:string|undefined,now=new Date()){
 if(!value)return onlineAvailability(settings,now).openNow?null:undefined;
 const found=onlineAvailability(settings,now).slots.find(s=>s.value===value);return found?new Date(found.value):undefined;
}
