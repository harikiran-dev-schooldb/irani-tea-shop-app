import type { CheckoutReceipt } from "./pos-checkout";
export type RefundRecord={id:string;orderId:string;amount:number;paymentMode:"cash"|"online";reason:string;reference:string;restocked:boolean;actorId:string;createdAt:string};
export type RefundLookup={orderId:string;receipt:CheckoutReceipt;canRestock:boolean;refund:RefundRecord|null;eligible:boolean};
export type RefundHistory={refunds:(RefundRecord&{orderNo:number})[]};
export function validateRefundInput(raw:Record<string,unknown>){
 const {orderId,amount,paymentMode,confirmed,restock}=raw;
 if(typeof orderId!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId))throw new Error("Invalid order ID.");
 if(typeof amount!=="number"||!Number.isSafeInteger(amount)||amount<=0||amount>2147483647)throw new Error("Invalid refund amount.");
 if(paymentMode!=="cash"&&paymentMode!=="online")throw new Error("Choose the original payment mode.");
 if(confirmed!==true||typeof restock!=="boolean")throw new Error("Confirm the actual refund and stock disposition.");
 const reason=typeof raw.reason==="string"?raw.reason.trim():"";
 const reference=typeof raw.reference==="string"?raw.reference.trim():"";
 if(reason.length<3||reason.length>240)throw new Error("Enter a refund reason (3–240 characters).");
 if(reference.length>120||(paymentMode==="online"&&!reference))throw new Error("Enter the actual UPI refund reference (maximum 120 characters).");
 return {orderId,amount,paymentMode,restock,reason,reference} as const;
}
