export type ArchivedReport={date:string;grossSales:number;refunds:number;netSales:number;expenses:number};
export type DeliveryAttempt={date:string;status:string;attemptedAt:string;updatedAt:string};
export type WhatsAppReportControl={configured:boolean;recipientMasked:string|null;template:string|null;language:string|null;archive:ArchivedReport|null;attempt:DeliveryAttempt|null;history:DeliveryAttempt[]};
export function confirmReportRequest(value:unknown,latestDate:string|null){
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const request=value as Record<string,unknown>;
 return request.confirmed===true&&typeof request.date==="string"&&latestDate!==null&&request.date===latestDate;
}
export function maskRecipient(recipient:string){return "••••••"+recipient.slice(-4);}
export function deliveryLabel(status:string){
 switch(status){
 case "accepted":return "Accepted by WhatsApp (delivery not confirmed)";
 case "attempting":return "Attempt recorded — check status before sending again";
 case "failed":return "Provider rejected the request — review configuration";
 case "unknown":return "Outcome uncertain — do not resend";
 default:return "Not attempted";
 }
}
