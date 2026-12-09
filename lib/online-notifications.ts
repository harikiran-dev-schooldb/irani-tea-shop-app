import { sendBusinessPush } from "@/lib/pwa-push-server";
import { customerOtpWhatsAppConfig } from "@/lib/whatsapp-config";

type Notice={phone:string;orderId:string;status:string;total:number};
function config(){
 const base=customerOtpWhatsAppConfig(process.env),template=process.env.WHATSAPP_ORDER_UPDATE_TEMPLATE?.trim(),language=process.env.WHATSAPP_ORDER_UPDATE_LANGUAGE?.trim()||"en";
 return base&&template&&/^[a-z0-9_]{1,100}$/.test(template)&&/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(language)?{...base,template,language}:null;
}
export function orderNoticesConfigured(){return Boolean(config());}
export async function sendOrderNotice({phone,orderId,status,total}:Notice){
 const c=config();if(!c||!/^[6-9]\d{9}$/.test(phone))return "disabled" as const;
 try{
  const response=await fetch(`https://graph.facebook.com/${c.version}/${c.phoneId}/messages`,{method:"POST",headers:{Authorization:`Bearer ${c.token}`,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to:`91${phone}`,type:"template",template:{name:c.template,language:{code:c.language},components:[{type:"body",parameters:[{type:"text",text:orderId.slice(0,8).toUpperCase()},{type:"text",text:status.replaceAll("_"," ")},{type:"text",text:`₹${total}`}]}]}}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
  const data=await response.json() as {messages?:{id?:string}[]};return response.ok&&data.messages?.[0]?.id?"accepted" as const:"failed" as const;
 }catch{return "unknown" as const;}
}
export async function sendOwnerOrderAlert(order:Notice){
 await sendBusinessPush("orders",order.orderId);
 if(process.env.SHOP_WHATSAPP_OWNER_CONSENT!=="true")return "disabled" as const;
 const recipient=process.env.WHATSAPP_OWNER_RECIPIENT?.trim()??"";if(!/^91[6-9]\d{9}$/.test(recipient))return "disabled" as const;
 return sendOrderNotice({...order,phone:recipient.slice(2),status:`new ${order.status}`});
}
