import {createCipheriv,createDecipheriv,createHash,randomBytes,timingSafeEqual} from "node:crypto";
// Paytm protocol requires AES-128-CBC with this fixed IV and a random 4-character salt.
// Protocol-compatible checksum, not a general-purpose encryption API.
const iv=Buffer.from("@@@@&&&&####$$$$");
function digest(body:string,salt:string){return createHash("sha256").update(body+"|"+salt).digest("hex")+salt;}
export function signPaytm(body:string,key:string){
 if(Buffer.byteLength(key)!==16)throw Error("Invalid Paytm key length");
 const cipher=createCipheriv("aes-128-cbc",Buffer.from(key),iv);
 return Buffer.concat([cipher.update(digest(body,randomBytes(3).toString("base64")),"utf8"),cipher.final()]).toString("base64");
}
export function verifyPaytm(body:string,key:string,signature:unknown){
 try{if(typeof signature!=="string"||signature.length>256||Buffer.byteLength(key)!==16)return false;
 const d=createDecipheriv("aes-128-cbc",Buffer.from(key),iv);const actual=Buffer.concat([d.update(Buffer.from(signature,"base64")),d.final()]);if(actual.length!==68)return false;
 const expected=Buffer.from(digest(body,actual.subarray(64).toString("utf8")));return expected.length===actual.length&&timingSafeEqual(actual,expected);
 }catch{return false;}
}
export function parseProviderAmount(v:unknown){if(typeof v!=="string"||!/^\d{1,10}(\.\d{1,2})?$/.test(v))return null;const [whole,frac=""]=v.split(".");const p=Number(whole)*100+Number(frac.padEnd(2,"0"));return Number.isSafeInteger(p)?p:null;}
export function verifyPaymentBody(body:Record<string,unknown>,expected:{mid:string;orderId:string;amountRupees:number}){
 const result=body.resultInfo as {resultStatus?:unknown}|undefined;
 if(result?.resultStatus!=="TXN_SUCCESS")return {status:"pending" as const};
 if(body.mid!==expected.mid||body.orderId!==expected.orderId||parseProviderAmount(body.txnAmount)!==expected.amountRupees*100||typeof body.txnId!=="string"||! /^[A-Za-z0-9._-]{1,100}$/.test(body.txnId)||body.paymentMode!=="UPI"||(body.refundAmt!==undefined&&parseProviderAmount(body.refundAmt)!==0))return {status:"review" as const};
 return {status:"verified" as const,txnId:body.txnId};
}
